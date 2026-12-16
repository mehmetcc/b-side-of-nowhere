import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type {
  CharacterId,
  CharacterPose,
  CharacterRig,
  GraphicsSettings,
  HotspotAnchor,
  HotspotDefinition,
  ProjectedHotspot,
  SceneBuilderResult,
  SkyPreset,
  StoryState,
  Vec3,
} from '../types';
import { createCharacterRig } from '../art/characters';
import { updateCharacterRigAnimation } from '../art/characterAnimations';
import { createSkyDomeMesh, type SkyDomeController } from '../art/shaders';
import { evaluateCondition } from '../story/StoryEngine';
import { CameraController } from './CameraController';
import { getParticlePresetForSky, ParticleSystem } from './ParticleSystem';
import { PostProcessPipeline } from './PostProcessPipeline';
import { RewindFX } from './RewindFX';
import { createWasmPhysicsWorld, initWasmSim, isWasmReady, type PhysicsWorld } from './WasmBridge';

export type SurfaceKind = 'wood' | 'asphalt' | 'grass' | 'pier' | 'concrete';

export interface GameEngineCallbacks {
  onHotspotsUpdated?: (hotspots: ProjectedHotspot[]) => void;
  onInteractHotspot?: (hotspotId: string) => void;
  onFootstep?: (surface?: SurfaceKind) => void;
  onRewindIntensity?: (intensity: number) => void;
}

const PLAYER_RADIUS = 0.38;
const WALK_SPEED = 3.6;
const SPRINT_SPEED = 4.9;
const CAMERA_KEY_ORBIT_SPEED = 1.9;
const POINTER_ORBIT_SENSITIVITY = 0.0055;
const HOTSPOT_PROJECT_RANGE = 8.0;
const HOTSPOT_INTERACT_RADIUS = 2.6;
const FOOTSTEP_STRIDE_METERS = 1.25;
const BASE_CAMERA_FOV = 48;
const CURIOUS_GLANCE_RANGE = 4.2;

const SKY_FOG_PRESETS: Record<SkyPreset, { color: number; density: number }> = {
  golden_hour: { color: 0xd89b6e, density: 0.015 },
  neon_club: { color: 0x160f20, density: 0.024 },
  indigo_rain: { color: 0x182536, density: 0.022 },
  red_darkroom: { color: 0x210b12, density: 0.028 },
  storm_twilight: { color: 0x1a1729, density: 0.02 },
};

interface FootstepRipple {
  mesh: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  age: number;
  duration: number;
  startOpacity: number;
  endScale: number;
}

function shortestAngleDelta(from: number, to: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

function disposeMaterial(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (const value of Object.values(matRecord)) {
    if (value && typeof value === 'object' && 'isTexture' in value) {
      (value as THREE.Texture).dispose();
    }
  }
  material.dispose();
}

function disposeObject3DResources(obj: THREE.Object3D): void {
  obj.traverse((child) => {
    const mesh = child as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    const mat = mesh.material;
    if (Array.isArray(mat)) {
      for (const m of mat) {
        disposeMaterial(m);
      }
    } else if (mat) {
      disposeMaterial(mat);
    }
  });
}

export class GameEngine {
  private readonly canvas: HTMLCanvasElement;
  private readonly callbacks: GameEngineCallbacks;

  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene: THREE.Scene;
  private readonly camera: THREE.PerspectiveCamera;
  private readonly peytonRig: CharacterRig;
  private readonly cameraController: CameraController;
  private readonly particleSystem: ParticleSystem;
  private readonly rewindFX: RewindFX;
  private readonly lightningLight: THREE.DirectionalLight;
  private postProcess: PostProcessPipeline | null = null;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;

  private wasmPhysics: PhysicsWorld | null = null;

  private sketchViewfinderEnabled = false;

  private currentScene: SceneBuilderResult | null = null;
  private skyDome: SkyDomeController | null = null;
  private storyState: StoryState | null = null;
  private hotspotsMeta: Record<string, HotspotDefinition> = {};

  private viewportWidth = 1280;
  private viewportHeight = 720;

  private readonly pressedKeys = new Set<string>();
  private isPointerDragging = false;
  private pointerDownX = 0;
  private pointerDownY = 0;
  private pointerLastX = 0;
  private pointerLastY = 0;
  private pointerTotalDrag = 0;
  private activePointerId: number | null = null;

  private movementEnabled = true;
  private paused = false;
  private overridePose: CharacterPose | null = null;

  private titleOrbitEnabled = false;
  private titleAnchor: Vec3 = { x: 0, y: 0, z: 0 };

  private momentOfCalmProgress: number | null = null;
  private activeHotspotId: string | null = null;

  private lastProjectedHotspots: ProjectedHotspot[] = [];
  private emittedEmptyHotspots = false;
  private lastHotspotEmitAt = 0;

  private perfAccumMs = 0;
  private perfFrames = 0;
  private perfDowngradeTier = 0;
  private maxAllowedDpr = 1.25;

  private rafId = 0;
  private lastTimestamp = 0;
  private elapsed = 0;
  private strideAccum = 0;
  private disposed = false;

  private readonly moveVelocity = new THREE.Vector2(0, 0);
  private readonly curiousLookTarget = new THREE.Vector3();
  private footstepLeftNext = true;
  private readonly footstepRingGeometry: THREE.RingGeometry;
  private footstepRipples: FootstepRipple[] = [];

  private resizeObserver: ResizeObserver | null = null;

  private readonly tempVec = new THREE.Vector3();
  private readonly tempProj = new THREE.Vector3();
  private readonly tempCandidate = new THREE.Vector3();

  private readonly handleKeyDown = (e: KeyboardEvent): void => {
    if (this.paused || !this.movementEnabled) {
      return;
    }

    const target = e.target as HTMLElement | null;
    if (
      target &&
      (target.tagName === 'INPUT' ||
        target.tagName === 'TEXTAREA' ||
        target.tagName === 'SELECT' ||
        target.isContentEditable)
    ) {
      return;
    }

    const code = e.code;
    this.pressedKeys.add(code);

    if (
      code === 'ArrowUp' ||
      code === 'ArrowDown' ||
      code === 'ArrowLeft' ||
      code === 'ArrowRight'
    ) {
      e.preventDefault();
    }
  };

  private readonly handleKeyUp = (e: KeyboardEvent): void => {
    this.pressedKeys.delete(e.code);
  };

  private readonly handleWindowBlur = (): void => {
    this.pressedKeys.clear();
    this.releasePointerCaptureSafe(this.activePointerId);
    this.isPointerDragging = false;
    this.activePointerId = null;
  };

  private readonly handleResize = (): void => {
    this.syncViewportSize();
  };

  private readonly handlePointerDown = (e: PointerEvent): void => {
    if (e.button !== 0 && e.button !== 2) return;
    if (this.paused) return;
    const mode = this.cameraController.getMode();
    if ((mode !== 'follow' || !this.movementEnabled) && mode !== 'viewfinder') {
      return;
    }
    this.activePointerId = e.pointerId;
    this.isPointerDragging = true;
    this.pointerDownX = e.clientX;
    this.pointerDownY = e.clientY;
    this.pointerLastX = e.clientX;
    this.pointerLastY = e.clientY;
    this.pointerTotalDrag = 0;
    try {
      this.canvas.setPointerCapture?.(e.pointerId);
    } catch {
      // Ignore unsupported pointer capture in synthetic events.
    }
  };

  private readonly handlePointerMove = (e: PointerEvent): void => {
    if (!this.isPointerDragging || this.activePointerId !== e.pointerId) return;
    if (this.paused) return;
    const mode = this.cameraController.getMode();
    if ((mode !== 'follow' || !this.movementEnabled) && mode !== 'viewfinder') {
      return;
    }
    const dx = e.clientX - this.pointerLastX;
    const dy = e.clientY - this.pointerLastY;
    this.pointerLastX = e.clientX;
    this.pointerLastY = e.clientY;
    this.pointerTotalDrag += Math.hypot(dx, dy);

    this.cameraController.orbitBy(
      -dx * POINTER_ORBIT_SENSITIVITY,
      dy * POINTER_ORBIT_SENSITIVITY * 0.65,
    );
  };

  private readonly handlePointerUp = (e: PointerEvent): void => {
    if (this.activePointerId !== e.pointerId) return;
    const wasClick =
      this.pointerTotalDrag < 6 &&
      Math.hypot(e.clientX - this.pointerDownX, e.clientY - this.pointerDownY) < 6 &&
      e.button === 0;

    this.releasePointerCaptureSafe(e.pointerId);
    this.isPointerDragging = false;
    this.activePointerId = null;

    if (wasClick) {
      this.tryClickProjectedHotspot(e.clientX, e.clientY);
    }
  };

  private readonly handlePointerCancel = (): void => {
    this.releasePointerCaptureSafe(this.activePointerId);
    this.isPointerDragging = false;
    this.activePointerId = null;
  };

  private releasePointerCaptureSafe(pointerId: number | null): void {
    if (pointerId === null) return;
    try {
      if (this.canvas.hasPointerCapture?.(pointerId)) {
        this.canvas.releasePointerCapture?.(pointerId);
      }
    } catch {
      // Ignore unsupported pointer capture in synthetic events.
    }
  }

  constructor(canvas: HTMLCanvasElement, callbacks: GameEngineCallbacks = {}) {
    this.canvas = canvas;
    this.callbacks = callbacks;

    void initWasmSim();

    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, this.maxAllowedDpr));

    this.scene = new THREE.Scene();

    const initW = Math.max(1, canvas.clientWidth || window.innerWidth || 1280);
    const initH = Math.max(1, canvas.clientHeight || window.innerHeight || 720);
    this.viewportWidth = initW;
    this.viewportHeight = initH;

    this.camera = new THREE.PerspectiveCamera(BASE_CAMERA_FOV, initW / initH, 0.1, 260);
    this.renderer.setSize(initW, initH, false);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      pmrem.compileEquirectangularShader();
      const roomEnv = new RoomEnvironment();
      this.envRenderTarget = pmrem.fromScene(roomEnv, 0.04);
      this.scene.environment = this.envRenderTarget.texture;
      this.scene.environmentIntensity = 0.45;
      roomEnv.dispose();
      pmrem.dispose();
    } catch {
      this.envRenderTarget = null;
    }

    this.footstepRingGeometry = new THREE.RingGeometry(0.055, 0.11, 20);
    this.footstepRingGeometry.rotateX(-Math.PI / 2);

    this.peytonRig = createCharacterRig('peyton');
    this.peytonRig.root.name = 'PeytonRig';
    this.scene.add(this.peytonRig.root);

    this.lightningLight = new THREE.DirectionalLight(0xcfe4ff, 0);
    this.lightningLight.position.set(12, 24, 8);
    this.scene.add(this.lightningLight);

    this.cameraController = new CameraController(this.camera);
    this.particleSystem = new ParticleSystem(this.scene, {
      onLightningFlash: (intensity) => {
        this.lightningLight.intensity = intensity * 2.2;
      },
    });
    this.rewindFX = new RewindFX((intensity) => {
      if (!this.disposed) {
        this.callbacks.onRewindIntensity?.(intensity);
      }
    });

    try {
      this.postProcess = new PostProcessPipeline(this.renderer, this.scene, this.camera);
      this.postProcess.setSize(initW, initH);
    } catch {
      this.postProcess = null;
    }

    this.bindEvents();
    this.syncViewportSize();

    this.lastTimestamp = performance.now();
    this.rafId = requestAnimationFrame(this.loop);
  }

  public loadScene(
    sceneResult: SceneBuilderResult,
    storyState: StoryState,
    hotspotsMeta: Record<string, HotspotDefinition>,
  ): void {
    if (this.disposed) return;

    this.cleanupActiveScene();
    this.setSketchViewfinderMode(false);

    this.currentScene = sceneResult;
    this.storyState = storyState;
    this.hotspotsMeta = hotspotsMeta;
    this.momentOfCalmProgress = null;
    this.cameraController.setMomentOfCalmCamera(null);
    this.cameraController.setDialogueFocus(null, this.peytonRig.root.position, null);

    this.scene.add(sceneResult.group);

    // Cap high-cost shadow maps (1024px) and cap active dynamic PointLights/SpotLights
    // per scene so Three.js PBR shaders don't loop over 20+ lights on every pixel.
    const pointLights: THREE.PointLight[] = [];
    const spotLights: THREE.SpotLight[] = [];
    let hemiLight: THREE.HemisphereLight | null = null;
    sceneResult.group.traverse((obj) => {
      const shadow = (obj as THREE.Light).isLight
        ? (obj as THREE.Light).shadow
        : undefined;
      if (shadow) {
        if (shadow.mapSize.x > 1024 || shadow.mapSize.y > 1024) {
          shadow.mapSize.set(
            Math.min(shadow.mapSize.x, 1024),
            Math.min(shadow.mapSize.y, 1024),
          );
          if (shadow.map) {
            shadow.map.dispose();
            shadow.map = null;
          }
        }
      }
      if (obj instanceof THREE.HemisphereLight && !hemiLight) {
        hemiLight = obj;
      } else if (obj instanceof THREE.PointLight) {
        pointLights.push(obj);
      } else if (obj instanceof THREE.SpotLight) {
        spotLights.push(obj);
      }
    });

    const MAX_ACTIVE_POINT_LIGHTS = 6;
    if (pointLights.length > MAX_ACTIVE_POINT_LIGHTS) {
      pointLights.sort(
        (a, b) =>
          b.intensity * (b.distance > 0 ? Math.min(b.distance, 24) : 12) -
          a.intensity * (a.distance > 0 ? Math.min(a.distance, 24) : 12),
      );
      let culledEnergy = 0;
      for (let i = MAX_ACTIVE_POINT_LIGHTS; i < pointLights.length; i++) {
        const light = pointLights[i];
        culledEnergy += light.intensity;
        light.removeFromParent();
        light.dispose();
      }
      if (hemiLight && culledEnergy > 0) {
        (hemiLight as THREE.HemisphereLight).intensity = Math.min(
          1.35,
          (hemiLight as THREE.HemisphereLight).intensity + culledEnergy * 0.015,
        );
      }
    }

    const MAX_ACTIVE_SPOT_LIGHTS = 2;
    if (spotLights.length > MAX_ACTIVE_SPOT_LIGHTS) {
      spotLights.sort((a, b) => b.intensity - a.intensity);
      for (let i = MAX_ACTIVE_SPOT_LIGHTS; i < spotLights.length; i++) {
        const spot = spotLights[i];
        spot.removeFromParent();
        spot.dispose();
      }
    }

    const fogPreset = SKY_FOG_PRESETS[sceneResult.skyPreset] ?? SKY_FOG_PRESETS.golden_hour;
    this.scene.fog = new THREE.FogExp2(fogPreset.color, fogPreset.density);

    this.skyDome = createSkyDomeMesh(sceneResult.skyPreset);
    this.skyDome.mesh.name = 'SkyDome';
    const skyMaterial = this.skyDome.mesh.material;
    if (skyMaterial && !Array.isArray(skyMaterial) && 'fog' in skyMaterial) {
      (skyMaterial as THREE.ShaderMaterial).fog = false;
    }
    this.scene.add(this.skyDome.mesh);

    this.particleSystem.setPreset(getParticlePresetForSky(sceneResult.skyPreset));
    this.postProcess?.setMood(sceneResult.skyPreset);

    this.peytonRig.root.position.set(
      sceneResult.spawnPoint.x,
      sceneResult.spawnPoint.y,
      sceneResult.spawnPoint.z,
    );
    this.peytonRig.root.rotation.y = sceneResult.spawnYaw;
    this.overridePose = null;
    this.moveVelocity.set(0, 0);
    this.strideAccum = 0;
    this.peytonRig.lookTarget = null;
    this.peytonRig.setPose('idle');

    // Align follow camera behind Peyton's initial facing direction
    this.cameraController.snapToFollow(
      this.peytonRig.root.position,
      sceneResult.spawnYaw + Math.PI,
    );

    sceneResult.applyVisualState(storyState);
    this.updateProjectedHotspots();

    this.ensureWasmPhysics();
  }

  public updateHotspotsMeta(
    hotspotsMeta: Record<string, HotspotDefinition>,
    storyState: StoryState,
  ): void {
    this.hotspotsMeta = hotspotsMeta;
    this.storyState = storyState;
    this.currentScene?.applyVisualState(storyState);
    this.updateProjectedHotspots();
  }

  public setMovementEnabled(enabled: boolean): void {
    const changed = this.movementEnabled !== enabled;
    this.movementEnabled = enabled;
    if (changed || !enabled) {
      this.pressedKeys.clear();
    }
    if (!enabled) {
      this.releasePointerCaptureSafe(this.activePointerId);
      this.isPointerDragging = false;
      this.activePointerId = null;
      this.moveVelocity.set(0, 0);
    }
  }

  public setPaused(paused: boolean): void {
    const changed = this.paused !== paused;
    this.paused = paused;
    if (changed || paused) {
      this.pressedKeys.clear();
    }
    if (paused) {
      this.releasePointerCaptureSafe(this.activePointerId);
      this.isPointerDragging = false;
      this.activePointerId = null;
      this.moveVelocity.set(0, 0);
    }
  }

  public setPeytonPose(pose: CharacterPose | null): void {
    this.overridePose = pose;
    if (pose) {
      this.peytonRig.setPose(pose);
    }
  }

  public getPlayerPosition(): Vec3 {
    const p = this.peytonRig.root.position;
    return { x: p.x, y: p.y, z: p.z };
  }

  public setPlayerPosition(pos: Vec3): void {
    this.peytonRig.root.position.set(pos.x, pos.y, pos.z);
    this.resolveCollisions();
    this.cameraController.snapToFollow(this.peytonRig.root.position);
    this.updateProjectedHotspots();
  }

  public setActiveHotspot(hotspotId: string | null): void {
    this.activeHotspotId = hotspotId;
  }

  public setDialogueFocus(
    target: CharacterId | 'hotspot' | 'wide' | THREE.Vector3 | Vec3 | null,
    mode: 'speaker' | 'wide' | null = 'speaker',
  ): void {
    if (!target || !mode) {
      this.cameraController.setDialogueFocus(null, this.peytonRig.root.position, null);
      this.peytonRig.lookTarget = null;
      return;
    }

    const peytonPos = this.peytonRig.root.position;

    if (target === 'wide') {
      const anchor = this.findHotspotAnchor(this.activeHotspotId);
      const rawPos = anchor
        ? new THREE.Vector3(anchor.position.x, anchor.position.y, anchor.position.z)
        : peytonPos.clone().add(new THREE.Vector3(0, 0, -2));
      const fallbackPos = rawPos.clone();
      fallbackPos.y = Math.max(0, rawPos.y - 1.2);
      this.cameraController.setDialogueFocus(fallbackPos, peytonPos, 'wide');
      this.peytonRig.lookTarget = null;
      return;
    }

    if (target === 'hotspot') {
      const anchor = this.findHotspotAnchor(this.activeHotspotId);
      if (anchor) {
        const rawFocus = anchor.cameraTarget
          ? new THREE.Vector3(anchor.cameraTarget.x, anchor.cameraTarget.y, anchor.cameraTarget.z)
          : new THREE.Vector3(anchor.position.x, anchor.position.y, anchor.position.z);
        const camFocus = rawFocus.clone();
        camFocus.y = Math.max(-0.25, rawFocus.y - 1.35);
        this.cameraController.setDialogueFocus(camFocus, peytonPos, mode);
        this.peytonRig.lookTarget = rawFocus.clone();
      }
      return;
    }

    if (typeof target === 'string') {
      if (target === 'peyton') {
        // Frame Peyton from in front when she speaks solo
        const forward = new THREE.Vector3(
          Math.sin(this.peytonRig.root.rotation.y),
          0,
          Math.cos(this.peytonRig.root.rotation.y),
        );
        const frontTarget = peytonPos.clone().addScaledVector(forward, 1.6);
        this.cameraController.setDialogueFocus(peytonPos, frontTarget, 'speaker');
        this.peytonRig.lookTarget = null;
        return;
      }

      const npcRig = this.currentScene?.npcRigs[target];
      if (npcRig) {
        const npcPos = npcRig.root.position.clone();
        this.cameraController.setDialogueFocus(npcPos, peytonPos, mode);
        this.peytonRig.lookTarget = npcPos.clone().setY(npcPos.y + 1.5);
        return;
      }

      const anchor = this.findHotspotAnchor(this.activeHotspotId);
      if (anchor) {
        const rawPos = new THREE.Vector3(anchor.position.x, anchor.position.y, anchor.position.z);
        const pos = rawPos.clone();
        pos.y = Math.max(-0.25, rawPos.y - 1.35);
        this.cameraController.setDialogueFocus(pos, peytonPos, mode);
        this.peytonRig.lookTarget = rawPos;
      }
      return;
    }

    const vec =
      target instanceof THREE.Vector3 ? target : new THREE.Vector3(target.x, target.y, target.z);
    this.cameraController.setDialogueFocus(vec, peytonPos, mode);
    this.peytonRig.lookTarget = vec.clone();
  }

  public setMomentOfCalmProgress(t: number | null): void {
    this.momentOfCalmProgress = t;
    if (t === null || !this.currentScene) {
      this.cameraController.setMomentOfCalmCamera(null);
      return;
    }
    const camState = this.currentScene.momentOfCalmCamera(THREE.MathUtils.clamp(t, 0, 1));
    this.cameraController.setMomentOfCalmCamera(camState);
  }

  public setTitleOrbit(enabled: boolean, anchor?: Vec3): void {
    this.titleOrbitEnabled = enabled;
    if (anchor) {
      this.titleAnchor = anchor;
    } else if (this.currentScene) {
      this.titleAnchor = this.currentScene.spawnPoint;
    }
    this.cameraController.setTitleOrbit(enabled, this.titleAnchor, this.elapsed);
  }

  public setRewindActive(active: boolean): void {
    this.rewindFX.setActive(active);
    this.particleSystem.setRewindSpin(active ? 2.6 : 0);
    if (active) {
      const origin = this.peytonRig.root.position.clone();
      origin.y += 1.05;
      this.particleSystem.emitRewindRibbonBurst(origin);
    }
  }

  public triggerRewindPulse(origin?: Vec3): void {
    this.rewindFX.triggerPulse(0.95);
    const burstOrigin = origin
      ? new THREE.Vector3(origin.x, origin.y, origin.z)
      : this.peytonRig.root.position.clone().add(new THREE.Vector3(0, 1.05, 0));
    this.particleSystem.emitRewindRibbonBurst(burstOrigin);
  }

  public setSketchViewfinderMode(enabled: boolean): void {
    if (this.disposed || this.sketchViewfinderEnabled === enabled) return;
    this.sketchViewfinderEnabled = enabled;
    this.cameraController.setViewfinderMode(enabled);
    // Hide Peyton while framing so her head isn't in front of the lens.
    this.peytonRig.root.visible = !enabled;
  }

  public adjustSketchZoom(fovDelta: number): void {
    if (this.disposed || !this.sketchViewfinderEnabled) return;
    // App.tsx passes FOV delta (-delta * 16); convert back to CameraController zoom delta.
    this.cameraController.adjustViewfinderZoom(-fovDelta / 16);
  }

  public getSketchZoom(): number {
    return this.cameraController.getTargetFov();
  }

  public captureCharcoalSketchDataUrl(): string | null {
    if (this.disposed || typeof document === 'undefined') return null;

    const width = 560;
    const height = 360;

    let renderTarget: THREE.WebGLRenderTarget;
    try {
      renderTarget = new THREE.WebGLRenderTarget(width, height, {
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
      });
    } catch {
      return null;
    }

    const previousTarget = this.renderer.getRenderTarget();
    const previousAspect = this.camera.aspect;

    let rendered = false;
    this.renderer.setRenderTarget(renderTarget);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    try {
      this.renderer.render(this.scene, this.camera);
      rendered = true;
    } catch {
      rendered = false;
    } finally {
      this.renderer.setRenderTarget(previousTarget);
      this.camera.aspect = previousAspect;
      this.camera.updateProjectionMatrix();
    }

    if (!rendered) {
      renderTarget.dispose();
      return null;
    }

    const pixels = new Uint8Array(width * height * 4);
    try {
      this.renderer.readRenderTargetPixels(renderTarget, 0, 0, width, height, pixels);
    } catch {
      renderTarget.dispose();
      return null;
    }
    renderTarget.dispose();

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    const imageData = ctx.createImageData(width, height);
    for (let y = 0; y < height; y++) {
      const srcRow = (height - 1 - y) * width * 4;
      const dstRow = y * width * 4;
      for (let x = 0; x < width; x++) {
        const s = srcRow + x * 4;
        const d = dstRow + x * 4;
        imageData.data[d] = pixels[s];
        imageData.data[d + 1] = pixels[s + 1];
        imageData.data[d + 2] = pixels[s + 2];
        imageData.data[d + 3] = 255;
      }
    }

    ctx.putImageData(this.applyCharcoalSketchPass(imageData, width, height), 0, 0);

    try {
      return canvas.toDataURL('image/jpeg', 0.86);
    } catch {
      return null;
    }
  }

  public setGraphicsSettings(settings: Partial<GraphicsSettings>): void {
    if (this.disposed) return;

    if (settings.quality !== undefined) {
      this.maxAllowedDpr = settings.quality === 'high' ? 1.25 : 1.0;
      const effectiveCap = this.perfDowngradeTier >= 1 ? 1.0 : this.maxAllowedDpr;
      this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, effectiveCap));
      this.postProcess?.setQuality(settings.quality);
      if (this.perfDowngradeTier < 2) {
        this.postProcess?.setBloomEnabled(true);
      }
    }
    if (settings.shadows !== undefined) {
      this.renderer.shadowMap.enabled = settings.shadows;
      this.renderer.shadowMap.needsUpdate = true;
    }
    if (settings.paperGrain !== undefined) {
      this.postProcess?.setPaperGrain(settings.paperGrain);
    }
  }

  public triggerPrimaryInteract(): void {
    if (this.disposed || this.paused) return;
    const nearest = this.lastProjectedHotspots.find((h) => h.isNearest);
    if (nearest) {
      this.activeHotspotId = nearest.id;
      this.callbacks.onInteractHotspot?.(nearest.id);
    }
  }

  public interactWithHotspot(hotspotId: string): void {
    if (this.disposed || this.paused) return;
    this.activeHotspotId = hotspotId;
    this.callbacks.onInteractHotspot?.(hotspotId);
  }

  public getProjectedHotspots(): ProjectedHotspot[] {
    return this.lastProjectedHotspots;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;

    if (this.rafId !== 0) {
      cancelAnimationFrame(this.rafId);
      this.rafId = 0;
    }

    this.unbindEvents();
    this.cleanupActiveScene();

    this.peytonRig.dispose();
    this.particleSystem.dispose();
    this.rewindFX.reset();
    this.footstepRingGeometry.dispose();

    if (this.postProcess) {
      this.postProcess.dispose();
      this.postProcess = null;
    }

    if (this.envRenderTarget) {
      this.scene.environment = null;
      this.envRenderTarget.dispose();
      this.envRenderTarget = null;
    }

    this.scene.remove(this.peytonRig.root);
    this.scene.remove(this.lightningLight);

    disposeObject3DResources(this.scene);
    this.renderer.dispose();
  }

  private readonly loop = (now: number): void => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    this.ensureWasmPhysics();

    const rawMs = now - this.lastTimestamp;
    const rawDt = rawMs / 1000;
    this.lastTimestamp = now;
    const dt = Math.min(Math.max(rawDt, 0.001), 0.08);

    if (!this.paused) {
      this.elapsed += dt;
      this.stepSimulation(dt);

      // Lightweight adaptive GPU governor: step down DPR -> bloom if sustained < 48 FPS.
      if (this.perfDowngradeTier < 2 && rawMs > 0 && rawMs < 250) {
        this.perfAccumMs += rawMs;
        this.perfFrames += 1;
        if (this.perfFrames >= 45) {
          const avgMs = this.perfAccumMs / this.perfFrames;
          this.perfAccumMs = 0;
          this.perfFrames = 0;
          if (avgMs > 21) {
            if (this.perfDowngradeTier === 0) {
              this.perfDowngradeTier = 1;
              this.renderer.setPixelRatio(1);
              this.postProcess?.setSize(this.viewportWidth, this.viewportHeight);
            } else if (this.perfDowngradeTier === 1) {
              this.perfDowngradeTier = 2;
              this.postProcess?.setBloomEnabled(false);
            }
          }
        }
      }
    }

    if (this.postProcess) {
      try {
        this.postProcess.render(this.paused ? 0 : dt);
      } catch {
        this.postProcess.dispose();
        this.postProcess = null;
        this.renderer.render(this.scene, this.camera);
      }
    } else {
      this.renderer.render(this.scene, this.camera);
    }
  };

  private stepSimulation(dt: number): void {
    const mode = this.cameraController.getMode();

    if (this.titleOrbitEnabled) {
      this.cameraController.setTitleOrbit(true, this.titleAnchor, this.elapsed);
    } else if (this.momentOfCalmProgress !== null && this.currentScene) {
      const camState = this.currentScene.momentOfCalmCamera(
        THREE.MathUtils.clamp(this.momentOfCalmProgress, 0, 1),
      );
      this.cameraController.setMomentOfCalmCamera(camState);
    }

    // Q / C keyboard camera orbit during free-roam (leaving E dedicated to Interact)
    if (mode === 'follow' && this.movementEnabled) {
      if (this.pressedKeys.has('KeyQ')) {
        this.cameraController.orbitBy(CAMERA_KEY_ORBIT_SPEED * dt, 0);
      }
      if (this.pressedKeys.has('KeyC')) {
        this.cameraController.orbitBy(-CAMERA_KEY_ORBIT_SPEED * dt, 0);
      }
    }

    // Player movement
    let moveSpeed = 0;
    if (this.currentScene && this.movementEnabled && mode === 'follow') {
      moveSpeed = this.updatePlayerMovement(dt);
    } else {
      this.moveVelocity.set(0, 0);
    }

    if (moveSpeed <= 0.05) {
      this.peytonRig.setPose(this.overridePose ?? 'idle');
      if (moveSpeed <= 0.01) {
        this.strideAccum = 0;
      }
    } else {
      this.peytonRig.setPose('walk');
    }

    if (mode === 'follow' && !this.overridePose) {
      this.updateCuriousHeadGlance(dt);
    }

    updateCharacterRigAnimation(this.peytonRig, dt, this.elapsed, moveSpeed);

    if (this.currentScene && this.storyState) {
      this.currentScene.update(dt, this.elapsed, this.storyState);
    }

    this.updateSkyDomeTime();
    this.particleSystem.update(dt, this.elapsed, this.peytonRig.root.position);
    this.updateFootstepRipples(dt);

    this.cameraController.update(dt, this.elapsed, this.peytonRig.root.position);
    const rewindIntensity = this.rewindFX.update(
      dt,
      this.elapsed,
      this.camera,
      this.cameraController.getTargetFov(),
    );
    this.postProcess?.setRewindIntensity(rewindIntensity);

    this.updateProjectedHotspots();
  }

  private updatePlayerMovement(dt: number): number {
    let forwardInput = 0;
    let rightInput = 0;

    if (this.pressedKeys.has('KeyW') || this.pressedKeys.has('ArrowUp')) forwardInput += 1;
    if (this.pressedKeys.has('KeyS') || this.pressedKeys.has('ArrowDown')) forwardInput -= 1;
    if (this.pressedKeys.has('KeyD') || this.pressedKeys.has('ArrowRight')) rightInput += 1;
    if (this.pressedKeys.has('KeyA') || this.pressedKeys.has('ArrowLeft')) rightInput -= 1;

    let dirX = 0;
    let dirZ = 0;
    let hasInput = forwardInput !== 0 || rightInput !== 0;

    if (hasInput) {
      const yaw = this.cameraController.getCameraYaw();
      const camForwardX = -Math.sin(yaw);
      const camForwardZ = -Math.cos(yaw);
      const camRightX = Math.cos(yaw);
      const camRightZ = -Math.sin(yaw);

      dirX = camForwardX * forwardInput + camRightX * rightInput;
      dirZ = camForwardZ * forwardInput + camRightZ * rightInput;
      const len = Math.hypot(dirX, dirZ);
      if (len < 0.0001) {
        hasInput = false;
        dirX = 0;
        dirZ = 0;
      } else {
        dirX /= len;
        dirZ /= len;
      }
    }

    const sprinting =
      this.pressedKeys.has('ShiftLeft') || this.pressedKeys.has('ShiftRight');
    const targetSpeed = hasInput ? (sprinting ? SPRINT_SPEED : WALK_SPEED) : 0;
    const targetVx = dirX * targetSpeed;
    const targetVz = dirZ * targetSpeed;

    const accelLambda = hasInput ? 11.5 : 14.0;
    const alpha = 1 - Math.exp(-accelLambda * dt);
    this.moveVelocity.x = THREE.MathUtils.lerp(this.moveVelocity.x, targetVx, alpha);
    this.moveVelocity.y = THREE.MathUtils.lerp(this.moveVelocity.y, targetVz, alpha);

    if (!hasInput && this.moveVelocity.lengthSq() < 0.0025) {
      this.moveVelocity.set(0, 0);
      return 0;
    }

    const prevX = this.peytonRig.root.position.x;
    const prevZ = this.peytonRig.root.position.z;

    this.peytonRig.root.position.x += this.moveVelocity.x * dt;
    this.peytonRig.root.position.z += this.moveVelocity.y * dt;

    this.resolveCollisions();

    const movedDist = Math.hypot(
      this.peytonRig.root.position.x - prevX,
      this.peytonRig.root.position.z - prevZ,
    );

    if (hasInput || this.moveVelocity.lengthSq() > 0.08) {
      const faceX = hasInput ? dirX : this.moveVelocity.x;
      const faceZ = hasInput ? dirZ : this.moveVelocity.y;
      if (Math.hypot(faceX, faceZ) > 0.01) {
        const targetYaw = Math.atan2(faceX, faceZ);
        this.peytonRig.root.rotation.y +=
          shortestAngleDelta(this.peytonRig.root.rotation.y, targetYaw) *
          Math.min(1, dt * 11);
      }
    }

    this.strideAccum += movedDist;
    if (this.strideAccum >= FOOTSTEP_STRIDE_METERS) {
      this.strideAccum -= FOOTSTEP_STRIDE_METERS;
      this.callbacks.onFootstep?.(this.detectSurfaceUnderPlayer());
      this.spawnFootstepRipple(sprinting);
    }

    return movedDist / Math.max(dt, 0.0001);
  }

  private updateCuriousHeadGlance(dt: number): void {
    if (!this.currentScene || !this.storyState) {
      this.peytonRig.lookTarget = null;
      return;
    }

    const playerPos = this.peytonRig.root.position;
    const fwdX = Math.sin(this.peytonRig.root.rotation.y);
    const fwdZ = Math.cos(this.peytonRig.root.rotation.y);

    let bestDist = CURIOUS_GLANCE_RANGE;
    let found = false;
    let bestX = 0;
    let bestY = 0;
    let bestZ = 0;

    for (const anchor of this.currentScene.hotspots) {
      const meta = this.hotspotsMeta[anchor.id];
      if (!meta) continue;
      if (meta.oneShotFlag && Boolean(this.storyState.flags[meta.oneShotFlag])) continue;
      if (!evaluateCondition(meta.condition, this.storyState)) continue;

      const cx = anchor.position.x;
      const cy = anchor.position.y;
      const cz = anchor.position.z;
      const dx = cx - playerPos.x;
      const dz = cz - playerPos.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz < 0.35 || horiz > bestDist) continue;

      const forwardDot = (dx * fwdX + dz * fwdZ) / horiz;
      if (forwardDot < -0.25) continue;

      this.tempCandidate.set(cx, cy, cz);
      const dist3d = playerPos.distanceTo(this.tempCandidate);
      if (dist3d >= bestDist) continue;

      this.tempProj.copy(this.tempCandidate).project(this.camera);
      const visible =
        this.tempProj.z >= -1 &&
        this.tempProj.z <= 1 &&
        Math.abs(this.tempProj.x) <= 1.1 &&
        Math.abs(this.tempProj.y) <= 1.1;
      if (!visible) continue;

      bestDist = dist3d;
      bestX = cx;
      bestY = cy;
      bestZ = cz;
      found = true;
    }

    const npcs = Object.values(this.currentScene.npcRigs);
    for (const npcRig of npcs) {
      if (!npcRig || !npcRig.root.visible) continue;
      const npcPos = npcRig.root.position;
      const cx = npcPos.x;
      const cy = npcPos.y + 1.5;
      const cz = npcPos.z;
      const dx = cx - playerPos.x;
      const dz = cz - playerPos.z;
      const horiz = Math.hypot(dx, dz);
      if (horiz < 0.35 || horiz > bestDist) continue;

      const forwardDot = (dx * fwdX + dz * fwdZ) / horiz;
      if (forwardDot < -0.25) continue;

      this.tempCandidate.set(cx, cy, cz);
      const dist3d = playerPos.distanceTo(this.tempCandidate);
      if (dist3d >= bestDist) continue;

      this.tempProj.copy(this.tempCandidate).project(this.camera);
      const visible =
        this.tempProj.z >= -1 &&
        this.tempProj.z <= 1 &&
        Math.abs(this.tempProj.x) <= 1.1 &&
        Math.abs(this.tempProj.y) <= 1.1;
      if (!visible) continue;

      bestDist = dist3d;
      bestX = cx;
      bestY = cy;
      bestZ = cz;
      found = true;
    }

    if (found) {
      this.tempCandidate.set(bestX, bestY, bestZ);
      if (this.peytonRig.lookTarget === null) {
        this.curiousLookTarget.copy(this.tempCandidate);
        this.peytonRig.lookTarget = this.curiousLookTarget;
      } else {
        const blend = 1 - Math.exp(-9.0 * dt);
        this.curiousLookTarget.lerp(this.tempCandidate, blend);
        this.peytonRig.lookTarget = this.curiousLookTarget;
      }
    } else {
      this.peytonRig.lookTarget = null;
    }
  }

  private getFootstepRippleStyle(preset: SkyPreset | undefined): {
    color: number;
    opacity: number;
    endScale: number;
  } {
    switch (preset) {
      case 'indigo_rain':
      case 'storm_twilight':
        return { color: 0xaad0f2, opacity: 0.44, endScale: 2.3 };
      case 'neon_club':
        return { color: 0xc98eff, opacity: 0.28, endScale: 1.9 };
      case 'red_darkroom':
        return { color: 0xd97373, opacity: 0.26, endScale: 1.85 };
      case 'golden_hour':
      default:
        return { color: 0xe6c79c, opacity: 0.28, endScale: 1.95 };
    }
  }

  private spawnFootstepRipple(brisk: boolean): void {
    const style = this.getFootstepRippleStyle(this.currentScene?.skyPreset);
    const startOpacity = style.opacity * (brisk ? 1.2 : 1.0);
    const endScale = style.endScale * (brisk ? 1.25 : 1.0);

    if (this.footstepRipples.length >= 8) {
      const oldest = this.footstepRipples.shift();
      if (oldest) {
        this.scene.remove(oldest.mesh);
        oldest.mesh.material.dispose();
      }
    }

    const material = new THREE.MeshBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: startOpacity,
      depthWrite: false,
    });

    const mesh = new THREE.Mesh(this.footstepRingGeometry, material);
    const yaw = this.peytonRig.root.rotation.y;
    const lateral = this.footstepLeftNext ? -0.11 : 0.11;
    this.footstepLeftNext = !this.footstepLeftNext;

    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);

    mesh.position.set(
      this.peytonRig.root.position.x + rightX * lateral,
      this.peytonRig.root.position.y + 0.025,
      this.peytonRig.root.position.z + rightZ * lateral,
    );
    mesh.scale.setScalar(0.55);
    this.scene.add(mesh);

    this.footstepRipples.push({
      mesh,
      age: 0,
      duration: brisk ? 0.38 : 0.46,
      startOpacity,
      endScale,
    });
  }

  private updateFootstepRipples(dt: number): void {
    for (let i = this.footstepRipples.length - 1; i >= 0; i--) {
      const ripple = this.footstepRipples[i];
      ripple.age += dt;
      if (ripple.age >= ripple.duration) {
        this.scene.remove(ripple.mesh);
        ripple.mesh.material.dispose();
        this.footstepRipples.splice(i, 1);
        continue;
      }

      const progress = ripple.age / ripple.duration;
      const eased = 1 - Math.pow(1 - progress, 2);
      const scale = THREE.MathUtils.lerp(0.55, ripple.endScale, eased);
      ripple.mesh.scale.setScalar(scale);
      ripple.mesh.material.opacity = ripple.startOpacity * (1 - progress);
    }
  }

  private clearFootstepRipples(): void {
    for (const ripple of this.footstepRipples) {
      this.scene.remove(ripple.mesh);
      ripple.mesh.material.dispose();
    }
    this.footstepRipples = [];
  }

  private ensureWasmPhysics(): void {
    if (this.disposed || this.wasmPhysics || !this.currentScene) return;
    if (!isWasmReady()) return;

    const world = createWasmPhysicsWorld();
    if (!world) return;

    try {
      world.set_bounds(
        this.currentScene.bounds.minX,
        this.currentScene.bounds.maxX,
        this.currentScene.bounds.minZ,
        this.currentScene.bounds.maxZ,
      );
      for (const box of this.currentScene.colliders) {
        world.add_collider(box.minX, box.maxX, box.minZ, box.maxZ);
      }
      this.wasmPhysics = world;
      this.cameraController.setPhysicsWorld(world);
    } catch {
      try {
        world.free();
      } catch {
        // Ignore — wasm module may already be torn down.
      }
      this.wasmPhysics = null;
    }
  }

  private detectSurfaceUnderPlayer(): SurfaceKind {
    if (!this.currentScene) return 'concrete';

    const act = this.currentScene.act;
    const x = this.peytonRig.root.position.x;
    const z = this.peytonRig.root.position.z;

    switch (act) {
      case 1:
        if (z < 3.8) return 'wood';
        if (x >= -4.5 && x <= 4.5 && z >= 3.8) return 'asphalt';
        return 'grass';
      case 2:
        return 'wood';
      case 3:
        return z >= -3 ? 'pier' : 'asphalt';
      case 4:
      case 5:
        return 'concrete';
      default:
        return 'concrete';
    }
  }

  private resolveCollisions(): void {
    if (!this.currentScene) return;

    const pos = this.peytonRig.root.position;

    if (this.wasmPhysics) {
      try {
        const resolved = this.wasmPhysics.resolve_circle_movement(pos.x, pos.z, PLAYER_RADIUS);
        pos.x = resolved[0];
        pos.z = resolved[1];
        return;
      } catch {
        // WASM resolution failed — drop it and fall back to the JS AABB path.
        try {
          this.wasmPhysics.free();
        } catch {
          // Ignore — wasm module may already be torn down.
        }
        this.wasmPhysics = null;
        this.cameraController.setPhysicsWorld(null);
      }
    }

    const { colliders, bounds } = this.currentScene;

    for (let iter = 0; iter < 2; iter++) {
      for (const box of colliders) {
        const closestX = THREE.MathUtils.clamp(pos.x, box.minX, box.maxX);
        const closestZ = THREE.MathUtils.clamp(pos.z, box.minZ, box.maxZ);
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq > 0 && distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
          const dist = Math.sqrt(distSq);
          const push = PLAYER_RADIUS - dist;
          pos.x += (dx / dist) * push;
          pos.z += (dz / dist) * push;
        } else if (distSq === 0) {
          // Center inside AABB: push out along nearest face
          const left = pos.x - box.minX;
          const right = box.maxX - pos.x;
          const top = pos.z - box.minZ;
          const bottom = box.maxZ - pos.z;
          const minPen = Math.min(left, right, top, bottom);

          if (minPen === left) pos.x = box.minX - PLAYER_RADIUS;
          else if (minPen === right) pos.x = box.maxX + PLAYER_RADIUS;
          else if (minPen === top) pos.z = box.minZ - PLAYER_RADIUS;
          else pos.z = box.maxZ + PLAYER_RADIUS;
        }
      }

      pos.x = THREE.MathUtils.clamp(
        pos.x,
        bounds.minX + PLAYER_RADIUS,
        bounds.maxX - PLAYER_RADIUS,
      );
      pos.z = THREE.MathUtils.clamp(
        pos.z,
        bounds.minZ + PLAYER_RADIUS,
        bounds.maxZ - PLAYER_RADIUS,
      );
    }
  }

  private applyCharcoalSketchPass(source: ImageData, width: number, height: number): ImageData {
    const src = source.data;
    const out = new Uint8ClampedArray(src.length);

    // 1. Perceptual luminance.
    const lum = new Float32Array(width * height);
    for (let i = 0; i < lum.length; i++) {
      const idx = i * 4;
      lum[i] = src[idx] * 0.299 + src[idx + 1] * 0.587 + src[idx + 2] * 0.114;
    }

    // 2. Crisp Sobel edge magnitude (normalized to [0, 1]).
    const edge = new Float32Array(width * height);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        const tl = lum[i - width - 1];
        const tc = lum[i - width];
        const tr = lum[i - width + 1];
        const ml = lum[i - 1];
        const mr = lum[i + 1];
        const bl = lum[i + width - 1];
        const bc = lum[i + width];
        const br = lum[i + width + 1];

        const gx = tr + 2 * mr + br - tl - 2 * ml - bl;
        const gy = bl + 2 * bc + br - tl - 2 * tc - tr;
        edge[i] = Math.min(1, Math.sqrt(gx * gx + gy * gy) / 240);
      }
    }

    // 3. Charcoal ink on warm cream paper with pencil cross-hatch + grain.
    const paperR = 0xf4;
    const paperG = 0xea;
    const paperB = 0xd5;
    const inkR = 0x2b;
    const inkG = 0x27;
    const inkB = 0x22;

    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const shade = (255 - lum[i]) / 255;

        const hatch1 = ((x + y) & 7) === 0 ? 1 : 0;
        const hatch2 = ((x - y + 4096) & 9) === 0 ? 1 : 0;
        const hatch = (hatch1 + hatch2) * shade * 0.16;

        let ink = edge[i] + shade * shade * 0.5 + hatch;
        if (ink > 1) ink = 1;

        const grain = (((x * 37) ^ (y * 53)) & 15) / 15 - 0.5;
        const paperNoise = grain * 5;

        const idx = i * 4;
        out[idx] = paperR + paperNoise + (inkR - paperR) * ink;
        out[idx + 1] = paperG + paperNoise + (inkG - paperG) * ink;
        out[idx + 2] = paperB + paperNoise + (inkB - paperB) * ink;
        out[idx + 3] = 255;
      }
    }

    return new ImageData(out, width, height);
  }

  private updateProjectedHotspots(): void {
    if (!this.currentScene || !this.storyState) return;

    const mode = this.cameraController.getMode();
    if (mode !== 'follow' || !this.movementEnabled) {
      if (!this.emittedEmptyHotspots) {
        this.lastProjectedHotspots = [];
        this.emittedEmptyHotspots = true;
        this.callbacks.onHotspotsUpdated?.([]);
      }
      return;
    }

    const playerPos = this.peytonRig.root.position;
    const projected: ProjectedHotspot[] = [];

    let nearestIndex = -1;
    let nearestDistance = Infinity;

    for (const anchor of this.currentScene.hotspots) {
      const meta = this.hotspotsMeta[anchor.id];
      if (!meta) continue;
      if (meta.oneShotFlag && Boolean(this.storyState.flags[meta.oneShotFlag])) continue;
      if (!evaluateCondition(meta.condition, this.storyState)) continue;

      this.tempVec.set(anchor.position.x, anchor.position.y, anchor.position.z);
      const distance = playerPos.distanceTo(this.tempVec);
      if (distance > HOTSPOT_PROJECT_RANGE) continue;

      this.tempProj.copy(this.tempVec).project(this.camera);
      const inFront = this.tempProj.z >= -1 && this.tempProj.z <= 1;
      const screenX = (this.tempProj.x * 0.5 + 0.5) * this.viewportWidth;
      const screenY = (-this.tempProj.y * 0.5 + 0.5) * this.viewportHeight;
      const visible =
        inFront &&
        screenX >= -48 &&
        screenX <= this.viewportWidth + 48 &&
        screenY >= -48 &&
        screenY <= this.viewportHeight + 48;

      const interactRadius = Math.max(HOTSPOT_INTERACT_RADIUS, anchor.radius || 0);
      const idx = projected.length;

      projected.push({
        id: anchor.id,
        label: meta.label,
        action: meta.action,
        screenX,
        screenY,
        distance,
        isNearest: false,
        isMomentOfCalm: Boolean(meta.isMomentOfCalm),
        isExit: Boolean(meta.isExitToNextAct),
        visible,
      });

      if (visible && distance <= interactRadius && distance < nearestDistance) {
        nearestDistance = distance;
        nearestIndex = idx;
      }
    }

    if (nearestIndex >= 0) {
      projected[nearestIndex].isNearest = true;
    }

    projected.sort((a, b) => a.distance - b.distance);
    if (!this.shouldEmitHotspots(projected)) {
      return;
    }
    this.lastProjectedHotspots = projected;
    this.emittedEmptyHotspots = projected.length === 0;
    this.lastHotspotEmitAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
    this.callbacks.onHotspotsUpdated?.(projected);
  }

  private shouldEmitHotspots(next: ProjectedHotspot[]): boolean {
    const prev = this.lastProjectedHotspots;
    if (next.length !== prev.length) return true;
    if (next.length === 0) return false;

    for (let i = 0; i < next.length; i++) {
      const a = prev[i];
      const b = next[i];
      if (
        a.id !== b.id ||
        a.isNearest !== b.isNearest ||
        a.visible !== b.visible ||
        a.label !== b.label ||
        a.action !== b.action
      ) {
        return true;
      }
    }

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    if (now - this.lastHotspotEmitAt < 50) {
      return false;
    }

    for (let i = 0; i < next.length; i++) {
      const a = prev[i];
      const b = next[i];
      if (!b.visible) continue;
      if (Math.abs(a.screenX - b.screenX) >= 2.5 || Math.abs(a.screenY - b.screenY) >= 2.5) {
        return true;
      }
    }
    return false;
  }

  private tryClickProjectedHotspot(clientX: number, clientY: number): void {
    if (this.paused || !this.movementEnabled || this.cameraController.getMode() !== 'follow') {
      return;
    }

    const rect = this.canvas.getBoundingClientRect();
    const clickX = clientX - rect.left;
    const clickY = clientY - rect.top;

    let best: ProjectedHotspot | null = null;
    let bestScore = Infinity;

    for (const h of this.lastProjectedHotspots) {
      if (!h.visible) continue;
      const pixelDist = Math.hypot(h.screenX - clickX, h.screenY - clickY);
      if (pixelDist <= 46 && pixelDist < bestScore) {
        bestScore = pixelDist;
        best = h;
      }
    }

    if (best) {
      this.interactWithHotspot(best.id);
    }
  }

  private findHotspotAnchor(hotspotId: string | null): HotspotAnchor | undefined {
    if (!hotspotId || !this.currentScene) return undefined;
    return this.currentScene.hotspots.find((h) => h.id === hotspotId);
  }

  private updateSkyDomeTime(): void {
    this.skyDome?.update(this.elapsed, this.particleSystem.getLightningIntensity());
  }

  private cleanupActiveScene(): void {
    if (this.currentScene) {
      this.scene.remove(this.currentScene.group);
      this.currentScene.dispose();
      this.currentScene = null;
    }

    if (this.wasmPhysics) {
      try {
        this.wasmPhysics.free();
      } catch {
        // Ignore — wasm module may already be torn down.
      }
      this.wasmPhysics = null;
      this.cameraController.setPhysicsWorld(null);
    }

    if (this.skyDome) {
      this.scene.remove(this.skyDome.mesh);
      this.skyDome.dispose();
      this.skyDome = null;
    }

    this.scene.fog = null;

    this.particleSystem.clearPresetLayers();
    this.clearFootstepRipples();
    this.lightningLight.intensity = 0;
    this.lastProjectedHotspots = [];
    this.emittedEmptyHotspots = false;
  }

  private syncViewportSize(): void {
    if (this.disposed) return;
    const width = Math.max(1, this.canvas.clientWidth || this.canvas.parentElement?.clientWidth || window.innerWidth || 1280);
    const height = Math.max(1, this.canvas.clientHeight || this.canvas.parentElement?.clientHeight || window.innerHeight || 720);

    if (width === this.viewportWidth && height === this.viewportHeight) return;

    this.viewportWidth = width;
    this.viewportHeight = height;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height, false);
    this.postProcess?.setSize(width, height);
  }

  private bindEvents(): void {
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.handleWindowBlur);
    window.addEventListener('resize', this.handleResize);

    this.canvas.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerCancel);

    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => {
        this.syncViewportSize();
      });
      this.resizeObserver.observe(this.canvas);
    }
  }

  private unbindEvents(): void {
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.handleWindowBlur);
    window.removeEventListener('resize', this.handleResize);

    this.canvas.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerCancel);

    if (this.resizeObserver) {
      this.resizeObserver.disconnect();
      this.resizeObserver = null;
    }
  }
}
