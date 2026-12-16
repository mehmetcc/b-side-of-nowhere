import * as THREE from 'three';
import type { SkyPreset } from '../types';
import { isWasmReady, createWasmParticleSim, type ParticleSim } from './WasmBridge';

export type ParticlePreset =
  | 'golden_leaves'
  | 'club_haze'
  | 'coastal_rain'
  | 'darkroom_dust'
  | 'storm_finale';

export interface ParticleSystemOptions {
  onLightningFlash?: (intensity: number) => void;
}

interface DriftLayer {
  kind: 'points';
  points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  positions: Float32Array;
  velocities: Float32Array;
  phases: Float32Array;
  count: number;
  boxWidth: number;
  boxHeight: number;
  swayAmp: number;
  swayFreq: number;
  wrapMode: 'fall' | 'float';
}

interface RainLayer {
  kind: 'rain';
  lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
  positions: Float32Array;
  velocities: Float32Array;
  count: number;
  streakLength: number;
  boxWidth: number;
  boxHeight: number;
  swirlStrength: number;
}

type ActiveLayer = DriftLayer | RainLayer;

type WasmLayer =
  | {
      kind: 'points';
      points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
      count: number;
    }
  | {
      kind: 'rain';
      lines: THREE.LineSegments<THREE.BufferGeometry, THREE.LineBasicMaterial>;
      count: number;
      streakLength: number;
      prevPositions: Float32Array;
    };

interface RewindBurst {
  points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  origin: THREE.Vector3;
  angles: Float32Array;
  radii: Float32Array;
  heights: Float32Array;
  speeds: Float32Array;
  count: number;
  age: number;
  duration: number;
}

export function getParticlePresetForSky(skyPreset: SkyPreset): ParticlePreset {
  switch (skyPreset) {
    case 'golden_hour':
      return 'golden_leaves';
    case 'neon_club':
      return 'club_haze';
    case 'indigo_rain':
      return 'coastal_rain';
    case 'red_darkroom':
      return 'darkroom_dust';
    case 'storm_twilight':
      return 'storm_finale';
  }
}

function wasmModeForPreset(preset: ParticlePreset): number {
  switch (preset) {
    case 'golden_leaves':
      return 0;
    case 'club_haze':
      return 1;
    case 'coastal_rain':
      return 2;
    case 'darkroom_dust':
      return 3;
    case 'storm_finale':
      return 4;
  }
}

function createSoftDiscTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
  grad.addColorStop(0.45, 'rgba(255, 255, 255, 0.8)');
  grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

function createLeafTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.save();
  ctx.translate(32, 32);
  ctx.rotate(-0.35);
  ctx.beginPath();
  ctx.moveTo(0, -24);
  ctx.bezierCurveTo(18, -10, 18, 12, 0, 24);
  ctx.bezierCurveTo(-18, 12, -18, -10, 0, -24);
  ctx.closePath();
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  const texture = new THREE.CanvasTexture(canvas);
  texture.needsUpdate = true;
  return texture;
}

export class ParticleSystem {
  private readonly scene: THREE.Scene;
  private readonly group = new THREE.Group();
  private readonly options: ParticleSystemOptions;

  private readonly discTexture: THREE.CanvasTexture | null;
  private readonly leafTexture: THREE.CanvasTexture | null;

  private currentPreset: ParticlePreset | null = null;
  private layers: ActiveLayer[] = [];
  private rewindBursts: RewindBurst[] = [];

  private wasmSim: ParticleSim | null = null;
  private wasmBuffer: Float32Array | null = null;
  private wasmLayer: WasmLayer | null = null;
  private rewindSpin = 0;

  private nextLightningAt = 4.5;
  private lightningIntensity = 0;

  constructor(scene: THREE.Scene, options: ParticleSystemOptions = {}) {
    this.scene = scene;
    this.options = options;
    this.group.name = 'ParticleSystemGroup';
    this.scene.add(this.group);

    this.discTexture = createSoftDiscTexture();
    this.leafTexture = createLeafTexture();
  }

  public getPreset(): ParticlePreset | null {
    return this.currentPreset;
  }

  public getLightningIntensity(): number {
    return this.lightningIntensity;
  }

  public setRewindSpin(spin: number): void {
    this.rewindSpin = spin;
    this.wasmSim?.set_rewind_spin(spin);
  }

  public setPreset(preset: ParticlePreset): void {
    this.clearPresetLayers();
    this.currentPreset = preset;
    this.lightningIntensity = 0;
    this.nextLightningAt = 3.5 + Math.random() * 4.5;

    if (isWasmReady()) {
      this.buildWasmLayer(wasmModeForPreset(preset));
      return;
    }

    switch (preset) {
      case 'golden_leaves':
        this.layers.push(
          this.createPointsLayer({
            count: 140,
            boxWidth: 26,
            boxHeight: 10,
            size: 0.24,
            opacity: 0.88,
            colors: [0xe68a2e, 0xd44b2f, 0xf4b942, 0xc73a2c],
            velX: [0.45, 1.05],
            velY: [-0.85, -0.35],
            velZ: [-0.35, 0.35],
            swayAmp: 0.85,
            swayFreq: 1.5,
            wrapMode: 'fall',
            useLeafTexture: true,
            additive: false,
          }),
          this.createPointsLayer({
            count: 120,
            boxWidth: 22,
            boxHeight: 8,
            size: 0.11,
            opacity: 0.52,
            colors: [0xffdfb0, 0xffe8c2, 0xf6b978],
            velX: [-0.15, 0.25],
            velY: [0.05, 0.2],
            velZ: [-0.15, 0.15],
            swayAmp: 0.35,
            swayFreq: 0.9,
            wrapMode: 'float',
            useLeafTexture: false,
            additive: true,
          }),
        );
        break;

      case 'club_haze':
        this.layers.push(
          this.createPointsLayer({
            count: 170,
            boxWidth: 22,
            boxHeight: 8,
            size: 0.16,
            opacity: 0.48,
            colors: [0xff4fa3, 0x7a5cff, 0x45d6ff, 0xff9f59],
            velX: [-0.18, 0.18],
            velY: [0.12, 0.38],
            velZ: [-0.18, 0.18],
            swayAmp: 0.45,
            swayFreq: 1.1,
            wrapMode: 'float',
            useLeafTexture: false,
            additive: true,
          }),
          this.createPointsLayer({
            count: 65,
            boxWidth: 16,
            boxHeight: 6,
            size: 0.1,
            opacity: 0.85,
            colors: [0xff6b3d, 0xffc66d, 0xff3b7f],
            velX: [-0.25, 0.25],
            velY: [0.5, 1.15],
            velZ: [-0.25, 0.25],
            swayAmp: 0.55,
            swayFreq: 2.3,
            wrapMode: 'float',
            useLeafTexture: false,
            additive: true,
          }),
        );
        break;

      case 'coastal_rain':
        this.layers.push(
          this.createRainLayer({
            count: 420,
            boxWidth: 26,
            boxHeight: 14,
            color: 0xa8c7e8,
            opacity: 0.44,
            velX: 1.6,
            velY: -13.5,
            velZ: 0.8,
            streakLength: 0.58,
            swirlStrength: 0,
          }),
          this.createPointsLayer({
            count: 90,
            boxWidth: 24,
            boxHeight: 6,
            size: 0.55,
            opacity: 0.16,
            colors: [0x829ec4, 0x9eb5d4],
            velX: [0.35, 0.8],
            velY: [-0.08, 0.08],
            velZ: [-0.2, 0.2],
            swayAmp: 0.3,
            swayFreq: 0.6,
            wrapMode: 'float',
            useLeafTexture: false,
            additive: false,
          }),
        );
        break;

      case 'darkroom_dust':
        this.layers.push(
          this.createPointsLayer({
            count: 130,
            boxWidth: 18,
            boxHeight: 7,
            size: 0.12,
            opacity: 0.58,
            colors: [0xff414d, 0xff7563, 0xd12638],
            velX: [-0.08, 0.08],
            velY: [0.02, 0.14],
            velZ: [-0.08, 0.08],
            swayAmp: 0.22,
            swayFreq: 0.65,
            wrapMode: 'float',
            useLeafTexture: false,
            additive: true,
          }),
        );
        break;

      case 'storm_finale':
        this.layers.push(
          this.createRainLayer({
            count: 680,
            boxWidth: 28,
            boxHeight: 15,
            color: 0xc5d8f0,
            opacity: 0.56,
            velX: 3.4,
            velY: -17.5,
            velZ: 1.9,
            streakLength: 0.85,
            swirlStrength: 2.2,
          }),
          this.createPointsLayer({
            count: 150,
            boxWidth: 26,
            boxHeight: 11,
            size: 0.25,
            opacity: 0.84,
            colors: [0x9e3b2e, 0xd4762c, 0x6b2833],
            velX: [1.8, 3.6],
            velY: [-1.4, -0.4],
            velZ: [0.6, 1.9],
            swayAmp: 1.5,
            swayFreq: 2.6,
            wrapMode: 'fall',
            useLeafTexture: true,
            additive: false,
          }),
        );
        break;
    }
  }

  public emitRewindRibbonBurst(origin: THREE.Vector3): void {
    const count = 96;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const angles = new Float32Array(count);
    const radii = new Float32Array(count);
    const heights = new Float32Array(count);
    const speeds = new Float32Array(count);

    const magenta = new THREE.Color(0xff2a85);
    const amber = new THREE.Color(0xffb347);
    const violet = new THREE.Color(0xc259ff);
    const palette = [magenta, amber, violet];

    for (let i = 0; i < count; i++) {
      angles[i] = (i / count) * Math.PI * 6 + Math.random() * 0.4;
      radii[i] = 0.25 + Math.random() * 1.45;
      heights[i] = -0.3 + Math.random() * 1.8;
      speeds[i] = 3.2 + Math.random() * 3.4;

      const x = origin.x + Math.cos(angles[i]) * radii[i];
      const y = origin.y + heights[i];
      const z = origin.z + Math.sin(angles[i]) * radii[i];
      positions[i * 3] = x;
      positions[i * 3 + 1] = y;
      positions[i * 3 + 2] = z;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const material = new THREE.PointsMaterial({
      size: 0.2,
      map: this.discTexture ?? undefined,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);

    this.rewindBursts.push({
      points,
      origin: origin.clone(),
      angles,
      radii,
      heights,
      speeds,
      count,
      age: 0,
      duration: 1.15,
    });
  }

  public update(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    const safeDt = Math.min(dt, 0.1);

    this.ensureWasmLayer();

    if (this.wasmSim && this.wasmLayer) {
      this.updateWasmLayer(safeDt, elapsed, playerPos);
    } else {
      for (const layer of this.layers) {
        if (layer.kind === 'points') {
          this.updatePointsLayer(layer, safeDt, elapsed, playerPos);
        } else {
          this.updateRainLayer(layer, safeDt, elapsed, playerPos);
        }
      }
    }

    if (this.currentPreset === 'storm_finale') {
      this.updateLightning(safeDt, elapsed);
    } else if (this.lightningIntensity > 0) {
      this.lightningIntensity = Math.max(0, this.lightningIntensity - safeDt * 6);
      this.options.onLightningFlash?.(this.lightningIntensity);
    }

    this.updateRewindBursts(safeDt);
  }

  public clearPresetLayers(): void {
    this.clearJsLayers();
    this.clearWasmLayer();
    this.currentPreset = null;
  }

  private clearJsLayers(): void {
    for (const layer of this.layers) {
      const obj = layer.kind === 'points' ? layer.points : layer.lines;
      this.group.remove(obj);
      obj.geometry.dispose();
      obj.material.dispose();
    }
    this.layers = [];
  }

  private clearWasmLayer(): void {
    if (this.wasmLayer) {
      const obj =
        this.wasmLayer.kind === 'points' ? this.wasmLayer.points : this.wasmLayer.lines;
      this.group.remove(obj);
      obj.geometry.dispose();
      obj.material.dispose();
    }
    this.wasmLayer = null;
    this.wasmBuffer = null;
    this.wasmSim?.free();
    this.wasmSim = null;
  }

  private ensureWasmLayer(): void {
    if (this.wasmSim) return;
    if (!isWasmReady()) return;
    if (!this.currentPreset) return;

    this.clearJsLayers();
    this.buildWasmLayer(wasmModeForPreset(this.currentPreset));
  }

  private buildWasmLayer(mode: number): void {
    const sim = createWasmParticleSim(mode);
    if (!sim) return;
    const count = sim.count();
    const len = sim.positions_len();
    const positions = new Float32Array(len);

    if (mode === 2 || mode === 4) {
      this.buildWasmRainLayer(sim, mode, count, positions);
    } else {
      this.buildWasmPointsLayer(sim, mode, count, positions);
    }

    sim.set_rewind_spin(this.rewindSpin);
  }

  private buildWasmPointsLayer(
    sim: ParticleSim,
    mode: number,
    count: number,
    positions: Float32Array,
  ): void {
    let size: number;
    let opacity: number;
    let additive: boolean;
    let useLeaf: boolean;
    let paletteHex: number[];

    switch (mode) {
      case 0:
        size = 0.18;
        opacity = 0.8;
        additive = false;
        useLeaf = true;
        paletteHex = [0xe68a2e, 0xd44b2f, 0xf4b942, 0xc73a2c];
        break;
      case 1:
        size = 0.14;
        opacity = 0.5;
        additive = true;
        useLeaf = false;
        paletteHex = [0xff4fa3, 0x7a5cff, 0x45d6ff, 0xff9f59];
        break;
      default:
        size = 0.12;
        opacity = 0.6;
        additive = true;
        useLeaf = false;
        paletteHex = [0xff414d, 0xff7563, 0xd12638];
        break;
    }

    const palette = paletteHex.map((hex) => new THREE.Color(hex));
    const colors = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const map = useLeaf ? this.leafTexture : this.discTexture;
    const material = new THREE.PointsMaterial({
      size,
      map: map ?? undefined,
      vertexColors: true,
      transparent: true,
      opacity,
      depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);

    this.wasmSim = sim;
    this.wasmBuffer = positions;
    this.wasmLayer = { kind: 'points', points, count };
  }

  private buildWasmRainLayer(
    sim: ParticleSim,
    mode: number,
    count: number,
    positions: Float32Array,
  ): void {
    const linePositions = new Float32Array(count * 6);
    const prevPositions = new Float32Array(count * 3);
    const streakLength = mode === 4 ? 0.9 : 0.6;
    const color = mode === 4 ? 0xc5d8f0 : 0xa8c7e8;
    const opacity = mode === 4 ? 0.6 : 0.5;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));

    const material = new THREE.LineBasicMaterial({
      color,
      transparent: true,
      opacity,
      depthWrite: false,
    });

    const lines = new THREE.LineSegments(geometry, material);
    lines.frustumCulled = false;
    this.group.add(lines);

    // Seed a sane first-frame streak: capture the freshly-spawned heads and
    // place each "previous" head one streak-length above (rain trails upward).
    sim.copy_positions(positions);
    for (let i = 0; i < count; i++) {
      prevPositions[i * 3] = positions[i * 3];
      prevPositions[i * 3 + 1] = positions[i * 3 + 1] + streakLength;
      prevPositions[i * 3 + 2] = positions[i * 3 + 2];
    }

    this.wasmSim = sim;
    this.wasmBuffer = positions;
    this.wasmLayer = { kind: 'rain', lines, count, streakLength, prevPositions };
  }

  private updateWasmLayer(dt: number, elapsed: number, playerPos: THREE.Vector3): void {
    const sim = this.wasmSim;
    const layer = this.wasmLayer;
    const buffer = this.wasmBuffer;
    if (!sim || !layer || !buffer) return;

    sim.step(dt, elapsed, playerPos.x, playerPos.y, playerPos.z);
    sim.copy_positions(buffer);

    if (layer.kind === 'points') {
      const posAttr = layer.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      posAttr.needsUpdate = true;
      return;
    }

    const { lines, count, streakLength, prevPositions } = layer;
    const linePositions = lines.geometry.getAttribute('position').array as Float32Array;

    for (let i = 0; i < count; i++) {
      const hx = buffer[i * 3];
      const hy = buffer[i * 3 + 1];
      const hz = buffer[i * 3 + 2];

      const dx = hx - prevPositions[i * 3];
      const dy = hy - prevPositions[i * 3 + 1];
      const dz = hz - prevPositions[i * 3 + 2];
      const len = Math.hypot(dx, dy, dz);

      let tx: number;
      let ty: number;
      let tz: number;
      if (len > 1e-4) {
        const inv = 1 / len;
        tx = hx - dx * inv * streakLength;
        ty = hy - dy * inv * streakLength;
        tz = hz - dz * inv * streakLength;
      } else {
        tx = hx;
        ty = hy + streakLength;
        tz = hz;
      }

      linePositions[i * 6] = hx;
      linePositions[i * 6 + 1] = hy;
      linePositions[i * 6 + 2] = hz;
      linePositions[i * 6 + 3] = tx;
      linePositions[i * 6 + 4] = ty;
      linePositions[i * 6 + 5] = tz;

      prevPositions[i * 3] = hx;
      prevPositions[i * 3 + 1] = hy;
      prevPositions[i * 3 + 2] = hz;
    }

    const posAttr = lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  public dispose(): void {
    this.clearPresetLayers();

    for (const burst of this.rewindBursts) {
      this.group.remove(burst.points);
      burst.points.geometry.dispose();
      burst.points.material.dispose();
    }
    this.rewindBursts = [];

    this.discTexture?.dispose();
    this.leafTexture?.dispose();
    this.scene.remove(this.group);
  }

  private createPointsLayer(config: {
    count: number;
    boxWidth: number;
    boxHeight: number;
    size: number;
    opacity: number;
    colors: number[];
    velX: [number, number];
    velY: [number, number];
    velZ: [number, number];
    swayAmp: number;
    swayFreq: number;
    wrapMode: 'fall' | 'float';
    useLeafTexture: boolean;
    additive: boolean;
  }): DriftLayer {
    const { count, boxWidth, boxHeight } = config;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const phases = new Float32Array(count);

    const palette = config.colors.map((hex) => new THREE.Color(hex));
    const halfW = boxWidth * 0.5;

    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * boxWidth;
      positions[i * 3 + 1] = Math.random() * boxHeight;
      positions[i * 3 + 2] = (Math.random() - 0.5) * boxWidth;

      // Ensure initial offset stays inside [-halfW, halfW]
      positions[i * 3] = THREE.MathUtils.clamp(positions[i * 3], -halfW, halfW);

      velocities[i * 3] = THREE.MathUtils.lerp(config.velX[0], config.velX[1], Math.random());
      velocities[i * 3 + 1] = THREE.MathUtils.lerp(config.velY[0], config.velY[1], Math.random());
      velocities[i * 3 + 2] = THREE.MathUtils.lerp(config.velZ[0], config.velZ[1], Math.random());
      phases[i] = Math.random() * Math.PI * 2;

      const c = palette[i % palette.length];
      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const map = config.useLeafTexture ? this.leafTexture : this.discTexture;
    const material = new THREE.PointsMaterial({
      size: config.size,
      map: map ?? undefined,
      vertexColors: true,
      transparent: true,
      opacity: config.opacity,
      depthWrite: false,
      blending: config.additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });

    const points = new THREE.Points(geometry, material);
    points.frustumCulled = false;
    this.group.add(points);

    return {
      kind: 'points',
      points,
      positions,
      velocities,
      phases,
      count,
      boxWidth,
      boxHeight,
      swayAmp: config.swayAmp,
      swayFreq: config.swayFreq,
      wrapMode: config.wrapMode,
    };
  }

  private createRainLayer(config: {
    count: number;
    boxWidth: number;
    boxHeight: number;
    color: number;
    opacity: number;
    velX: number;
    velY: number;
    velZ: number;
    streakLength: number;
    swirlStrength: number;
  }): RainLayer {
    const { count, boxWidth, boxHeight, streakLength } = config;
    const positions = new Float32Array(count * 6);
    const velocities = new Float32Array(count * 3);

    for (let i = 0; i < count; i++) {
      const x = (Math.random() - 0.5) * boxWidth;
      const y = Math.random() * boxHeight;
      const z = (Math.random() - 0.5) * boxWidth;

      const speedScale = 0.85 + Math.random() * 0.35;
      const vx = config.velX * speedScale;
      const vy = config.velY * speedScale;
      const vz = config.velZ * speedScale;

      velocities[i * 3] = vx;
      velocities[i * 3 + 1] = vy;
      velocities[i * 3 + 2] = vz;

      const lenInv = 1 / Math.hypot(vx, vy, vz);
      positions[i * 6] = x;
      positions[i * 6 + 1] = y;
      positions[i * 6 + 2] = z;
      positions[i * 6 + 3] = x - vx * lenInv * streakLength;
      positions[i * 6 + 4] = y - vy * lenInv * streakLength;
      positions[i * 6 + 5] = z - vz * lenInv * streakLength;
    }

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    const material = new THREE.LineBasicMaterial({
      color: config.color,
      transparent: true,
      opacity: config.opacity,
      depthWrite: false,
    });

    const lines = new THREE.LineSegments(geometry, material);
    lines.frustumCulled = false;
    this.group.add(lines);

    return {
      kind: 'rain',
      lines,
      positions,
      velocities,
      count,
      streakLength,
      boxWidth,
      boxHeight,
      swirlStrength: config.swirlStrength,
    };
  }

  private updatePointsLayer(
    layer: DriftLayer,
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
  ): void {
    const { positions, velocities, phases, count, boxWidth, boxHeight, swayAmp, swayFreq, wrapMode } = layer;
    const halfW = boxWidth * 0.5;
    const minY = playerPos.y - 0.3;
    const maxY = playerPos.y + boxHeight;

    for (let i = 0; i < count; i++) {
      const idx = i * 3;
      const phase = phases[i];

      let x = positions[idx] + (velocities[idx] + Math.sin(elapsed * swayFreq + phase) * swayAmp) * dt;
      let y = positions[idx + 1] + velocities[idx + 1] * dt;
      let z = positions[idx + 2] + (velocities[idx + 2] + Math.cos(elapsed * swayFreq * 0.8 + phase) * swayAmp * 0.7) * dt;

      if (x < playerPos.x - halfW) x += boxWidth;
      else if (x > playerPos.x + halfW) x -= boxWidth;

      if (z < playerPos.z - halfW) z += boxWidth;
      else if (z > playerPos.z + halfW) z -= boxWidth;

      if (wrapMode === 'fall') {
        if (y < minY) {
          y = maxY;
          x = playerPos.x + (Math.random() - 0.5) * boxWidth;
          z = playerPos.z + (Math.random() - 0.5) * boxWidth;
        } else if (y > maxY + 1) {
          y = minY + 0.5;
        }
      } else {
        if (y < minY) y += boxHeight;
        else if (y > maxY) y -= boxHeight;
      }

      positions[idx] = x;
      positions[idx + 1] = y;
      positions[idx + 2] = z;
    }

    const posAttr = layer.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  private updateRainLayer(
    layer: RainLayer,
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
  ): void {
    const { positions, velocities, count, boxWidth, boxHeight, streakLength, swirlStrength } = layer;
    const halfW = boxWidth * 0.5;
    const minY = playerPos.y - 0.2;
    const maxY = playerPos.y + boxHeight;

    const gustX = swirlStrength > 0 ? Math.sin(elapsed * 1.4) * swirlStrength : 0;
    const gustZ = swirlStrength > 0 ? Math.cos(elapsed * 1.1) * swirlStrength : 0;

    for (let i = 0; i < count; i++) {
      const vIdx = i * 3;
      const pIdx = i * 6;

      const vx = velocities[vIdx] + gustX;
      const vy = velocities[vIdx + 1];
      const vz = velocities[vIdx + 2] + gustZ;

      let x = positions[pIdx] + vx * dt;
      let y = positions[pIdx + 1] + vy * dt;
      let z = positions[pIdx + 2] + vz * dt;

      if (y < minY) {
        y = maxY;
        x = playerPos.x + (Math.random() - 0.5) * boxWidth;
        z = playerPos.z + (Math.random() - 0.5) * boxWidth;
      } else {
        if (x < playerPos.x - halfW) x += boxWidth;
        else if (x > playerPos.x + halfW) x -= boxWidth;

        if (z < playerPos.z - halfW) z += boxWidth;
        else if (z > playerPos.z + halfW) z -= boxWidth;
      }

      const lenInv = 1 / Math.max(0.001, Math.hypot(vx, vy, vz));
      positions[pIdx] = x;
      positions[pIdx + 1] = y;
      positions[pIdx + 2] = z;
      positions[pIdx + 3] = x - vx * lenInv * streakLength;
      positions[pIdx + 4] = y - vy * lenInv * streakLength;
      positions[pIdx + 5] = z - vz * lenInv * streakLength;
    }

    const posAttr = layer.lines.geometry.getAttribute('position') as THREE.BufferAttribute;
    posAttr.needsUpdate = true;
  }

  private updateLightning(dt: number, elapsed: number): void {
    if (elapsed >= this.nextLightningAt) {
      this.lightningIntensity = 1.0;
      this.nextLightningAt = elapsed + 5.0 + Math.random() * 7.5;
      this.options.onLightningFlash?.(this.lightningIntensity);
      return;
    }

    if (this.lightningIntensity > 0) {
      this.lightningIntensity = Math.max(0, this.lightningIntensity - dt * 5.2);
      this.options.onLightningFlash?.(this.lightningIntensity);
    }
  }

  private updateRewindBursts(dt: number): void {
    for (let b = this.rewindBursts.length - 1; b >= 0; b--) {
      const burst = this.rewindBursts[b];
      burst.age += dt;

      if (burst.age >= burst.duration) {
        this.group.remove(burst.points);
        burst.points.geometry.dispose();
        burst.points.material.dispose();
        this.rewindBursts.splice(b, 1);
        continue;
      }

      const progress = burst.age / burst.duration;
      const posAttr = burst.points.geometry.getAttribute('position') as THREE.BufferAttribute;
      const positions = posAttr.array as Float32Array;

      for (let i = 0; i < burst.count; i++) {
        const angle = burst.angles[i] - burst.age * burst.speeds[i];
        const radius = burst.radii[i] * (1 - progress * 0.72) + Math.sin(progress * Math.PI) * 0.25;
        const height = burst.heights[i] + burst.age * 1.15;

        positions[i * 3] = burst.origin.x + Math.cos(angle) * radius;
        positions[i * 3 + 1] = burst.origin.y + height;
        positions[i * 3 + 2] = burst.origin.z + Math.sin(angle) * radius;
      }

      posAttr.needsUpdate = true;
      burst.points.material.opacity = (1 - progress) * 0.95;
    }
  }
}
