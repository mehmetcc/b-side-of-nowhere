import * as THREE from 'three';
import type { SkyPreset } from '../types/scene';
import { getTexture, type PainterlyTextureId } from './textures';

export interface PainterlyMaterialOptions {
  color?: number;
  textureId?: PainterlyTextureId;
  customTexture?: THREE.Texture;
  roughness?: number;
  metalness?: number;
  rimColor?: number;
  rimStrength?: number;
  emissive?: number;
  emissiveIntensity?: number;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

export interface SkyDomeController {
  mesh: THREE.Mesh;
  update: (elapsed: number, lightningFlash?: number) => void;
  dispose: () => void;
}

export interface WaterMeshController {
  mesh: THREE.Mesh;
  update: (elapsed: number) => void;
  dispose: () => void;
}

export interface GodRayConeOptions {
  color: number;
  opacity?: number;
  radiusTop?: number;
  radiusBottom?: number;
  height?: number;
}

export function createPainterlyMaterial(
  opts: PainterlyMaterialOptions,
): THREE.MeshStandardMaterial {
  const map =
    opts.customTexture ??
    (opts.textureId !== undefined ? getTexture(opts.textureId) : undefined);

  const initialOpacity = opts.opacity ?? 1.0;
  const baseTransparent = opts.transparent ?? initialOpacity < 0.999;

  const material = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff,
    map: map ?? null,
    roughness: opts.roughness ?? 0.78,
    metalness: opts.metalness ?? 0.06,
    emissive: new THREE.Color(opts.emissive ?? 0x000000),
    emissiveIntensity: opts.emissiveIntensity ?? 1.0,
    transparent: baseTransparent,
    opacity: initialOpacity,
    depthWrite: !baseTransparent,
    side: opts.side ?? THREE.FrontSide,
  });

  const painterlyUniforms = {
    uRimColor: { value: new THREE.Color(opts.rimColor ?? 0xffbe88) },
    uRimStrength: { value: opts.rimStrength ?? 0.26 },
  };

  material.userData.painterlyUniforms = painterlyUniforms;
  material.userData.setOpacity = (nextOpacity: number): void => {
    const clamped = Math.max(0, Math.min(1, nextOpacity));
    const shouldBeTransparent = Boolean(opts.transparent) || clamped < 0.999;
    const transparencyChanged = material.transparent !== shouldBeTransparent;
    material.opacity = clamped;
    material.transparent = shouldBeTransparent;
    material.depthWrite = !shouldBeTransparent;
    if (transparencyChanged) {
      material.needsUpdate = true;
    }
  };

  material.customProgramCacheKey = () => 'painterly_standard_v1';
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uRimColor = painterlyUniforms.uRimColor;
    shader.uniforms.uRimStrength = painterlyUniforms.uRimStrength;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
varying vec3 vPainterlyWorldPos;`,
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
vPainterlyWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`,
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
uniform vec3 uRimColor;
uniform float uRimStrength;
varying vec3 vPainterlyWorldPos;

float painterlyHash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}`,
      )
      .replace(
        '#include <dithering_fragment>',
        `{
  vec3 pViewDir = normalize(vViewPosition);
  vec3 pNormal = normalize(normal);
  float pFresnel = pow(1.0 - clamp(abs(dot(pNormal, pViewDir)), 0.0, 1.0), 2.5);
  gl_FragColor.rgb += uRimColor * pFresnel * uRimStrength;

  float brushWave = sin(vPainterlyWorldPos.x * 9.0 + vPainterlyWorldPos.y * 5.0 + vPainterlyWorldPos.z * 7.0);
  float paperNoise = painterlyHash(floor(gl_FragCoord.xy * 0.5)) - 0.5;
  float tonalShift = (brushWave * 0.35 + paperNoise * 0.65) * 0.045;
  gl_FragColor.rgb = clamp(gl_FragColor.rgb * (1.0 + tonalShift), 0.0, 4.0);
}
#include <dithering_fragment>`,
      );
  };

  return material;
}

interface SkyPresetConfig {
  zenith: number;
  mid: number;
  horizon: number;
  nadir: number;
  cloud: number;
  cloudRim: number;
  sunColor: number;
  sunDir: [number, number, number];
  sunSize: number;
  sunGlow: number;
  starStrength: number;
  cloudDensity: number;
}

const SKY_PRESETS: Record<SkyPreset, SkyPresetConfig> = {
  golden_hour: {
    zenith: 0x2a2444,
    mid: 0x9b4e5a,
    horizon: 0xf4a056,
    nadir: 0x3b242c,
    cloud: 0x6f3e52,
    cloudRim: 0xffcb82,
    sunColor: 0xffe09c,
    sunDir: [-0.62, 0.16, -0.76],
    sunSize: 0.055,
    sunGlow: 0.55,
    starStrength: 0.15,
    cloudDensity: 0.48,
  },
  neon_club: {
    zenith: 0x0c0b1a,
    mid: 0x261233,
    horizon: 0x6a1c54,
    nadir: 0x100816,
    cloud: 0x1c122a,
    cloudRim: 0xda4a8c,
    sunColor: 0x86e8ff,
    sunDir: [0.48, 0.24, -0.84],
    sunSize: 0.024,
    sunGlow: 0.34,
    starStrength: 0.52,
    cloudDensity: 0.36,
  },
  indigo_rain: {
    zenith: 0x10182b,
    mid: 0x21314d,
    horizon: 0x4b647d,
    nadir: 0x121924,
    cloud: 0x1b273c,
    cloudRim: 0x7fa2bf,
    sunColor: 0xcfe2f5,
    sunDir: [0.35, 0.38, -0.85],
    sunSize: 0.032,
    sunGlow: 0.25,
    starStrength: 0.18,
    cloudDensity: 0.72,
  },
  red_darkroom: {
    zenith: 0x16070a,
    mid: 0x3d0c14,
    horizon: 0x8a1c22,
    nadir: 0x140508,
    cloud: 0x2a0910,
    cloudRim: 0xd94842,
    sunColor: 0xff624a,
    sunDir: [-0.42, 0.28, -0.86],
    sunSize: 0.028,
    sunGlow: 0.38,
    starStrength: 0.08,
    cloudDensity: 0.42,
  },
  storm_twilight: {
    zenith: 0x121426,
    mid: 0x2b2c4a,
    horizon: 0x62738c,
    nadir: 0x141622,
    cloud: 0x1c1f34,
    cloudRim: 0xa6b9d8,
    sunColor: 0xd8e8ff,
    sunDir: [-0.5, 0.34, -0.8],
    sunSize: 0.034,
    sunGlow: 0.3,
    starStrength: 0.24,
    cloudDensity: 0.78,
  },
};

export function createSkyDomeMesh(preset: SkyPreset): SkyDomeController {
  const cfg = SKY_PRESETS[preset];
  const sunVec = new THREE.Vector3(...cfg.sunDir).normalize();

  const uniforms = {
    uTime: { value: 0 },
    uLightning: { value: 0 },
    uZenith: { value: new THREE.Color(cfg.zenith) },
    uMid: { value: new THREE.Color(cfg.mid) },
    uHorizon: { value: new THREE.Color(cfg.horizon) },
    uNadir: { value: new THREE.Color(cfg.nadir) },
    uCloud: { value: new THREE.Color(cfg.cloud) },
    uCloudRim: { value: new THREE.Color(cfg.cloudRim) },
    uSunColor: { value: new THREE.Color(cfg.sunColor) },
    uSunDir: { value: sunVec },
    uSunSize: { value: cfg.sunSize },
    uSunGlow: { value: cfg.sunGlow },
    uStarStrength: { value: cfg.starStrength },
    uCloudDensity: { value: cfg.cloudDensity },
  };

  const geometry = new THREE.SphereGeometry(180, 40, 28);
  const material = new THREE.ShaderMaterial({
    uniforms,
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: `
varying vec3 vWorldDir;

void main() {
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldDir = normalize(position);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}`,
    fragmentShader: `
uniform float uTime;
uniform float uLightning;
uniform vec3 uZenith;
uniform vec3 uMid;
uniform vec3 uHorizon;
uniform vec3 uNadir;
uniform vec3 uCloud;
uniform vec3 uCloudRim;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uSunSize;
uniform float uSunGlow;
uniform float uStarStrength;
uniform float uCloudDensity;

varying vec3 vWorldDir;

float hash21(vec2 p) {
  p = fract(p * vec2(234.34, 435.345));
  p += dot(p, p + 34.23);
  return fract(p.x * p.y);
}

float valueNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = hash21(i);
  float b = hash21(i + vec2(1.0, 0.0));
  float c = hash21(i + vec2(0.0, 1.0));
  float d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

float fbm(vec2 p) {
  float value = 0.0;
  float amp = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 4; i++) {
    value += amp * valueNoise(p);
    p = rot * p * 2.03;
    amp *= 0.5;
  }
  return value;
}

void main() {
  vec3 dir = normalize(vWorldDir);
  float y = dir.y;

  // Multi-stop painted sky gradient
  vec3 sky = mix(uNadir, uHorizon, smoothstep(-0.25, 0.02, y));
  sky = mix(sky, uMid, smoothstep(0.0, 0.34, y));
  sky = mix(sky, uZenith, smoothstep(0.28, 0.88, y));

  // Sun / moon disc & atmospheric halo
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
  float sunDisc = smoothstep(1.0 - uSunSize * 0.035, 1.0 - uSunSize * 0.012, sunDot);
  float sunHalo = pow(sunDot, 10.0) * uSunGlow + pow(sunDot, 3.0) * (uSunGlow * 0.35);
  sky += uSunColor * (sunHalo + sunDisc * 1.15);

  // Twinkling stars in upper dome
  if (y > 0.05 && uStarStrength > 0.01) {
    vec2 starUv = vec2(atan(dir.z, dir.x) * 18.0, dir.y * 28.0);
    vec2 starCell = floor(starUv);
    vec2 starLocal = fract(starUv) - 0.5;
    float rnd = hash21(starCell);
    if (rnd > 0.965) {
      float twinkle = 0.6 + 0.4 * sin(uTime * (2.0 + rnd * 4.0) + rnd * 40.0);
      float starMask = smoothstep(0.18, 0.02, length(starLocal));
      sky += vec3(0.95, 0.92, 1.0) * starMask * twinkle * uStarStrength * smoothstep(0.05, 0.45, y);
    }
  }

  // Drifting painterly cloud bands
  float horizonMask = smoothstep(-0.04, 0.14, y) * (1.0 - smoothstep(0.55, 0.95, y));
  vec2 cloudUv = dir.xz / (abs(y) + 0.24);
  cloudUv += vec2(uTime * 0.016, uTime * 0.006);
  float n1 = fbm(cloudUv * 1.15);
  float n2 = fbm(cloudUv * 2.4 - vec2(uTime * 0.02, 0.0));
  float band = n1 * 0.68 + n2 * 0.32;
  float cloudMask = smoothstep(1.0 - uCloudDensity, 1.0 - uCloudDensity * 0.35, band) * horizonMask;
  float rimFactor = smoothstep(0.35, 0.85, n2) * (0.35 + 0.65 * pow(sunDot, 2.0));
  vec3 cloudCol = mix(uCloud, uCloudRim, rimFactor);
  sky = mix(sky, cloudCol, cloudMask * 0.85);

  // Storm lightning flash illumination
  float flash = clamp(uLightning, 0.0, 1.5);
  if (flash > 0.001) {
    vec3 boltGlow = vec3(0.78, 0.88, 1.0);
    float cloudFlash = (0.35 + cloudMask * 0.85 + pow(1.0 - abs(y), 2.0) * 0.35) * flash;
    sky += boltGlow * cloudFlash;
  }

  // Subtle painted dither
  float grain = (hash21(gl_FragCoord.xy) - 0.5) * 0.018;
  sky += grain;

  gl_FragColor = vec4(sky, 1.0);
}`,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = `SkyDome_${preset}`;
  mesh.frustumCulled = false;

  return {
    mesh,
    update: (elapsed: number, lightningFlash = 0): void => {
      uniforms.uTime.value = elapsed;
      uniforms.uLightning.value = lightningFlash;
    },
    dispose: (): void => {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createWaterMesh(width: number, depth: number): WaterMeshController {
  const geometry = new THREE.PlaneGeometry(width, depth, 64, 64);
  geometry.rotateX(-Math.PI / 2);

  const uniforms = {
    uTime: { value: 0 },
    uDeepColor: { value: new THREE.Color(0x0c1e32) },
    uShallowColor: { value: new THREE.Color(0x1f4b66) },
    uShimmerColor: { value: new THREE.Color(0xbcdaf2) },
    uFoamColor: { value: new THREE.Color(0xdfeaf0) },
  };

  const material = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    vertexShader: `
uniform float uTime;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWaveNormal;
varying float vWaveHeight;

float waveElevation(vec2 p, float t) {
  float w1 = sin(p.x * 0.38 + t * 1.15) * cos(p.y * 0.24 + t * 0.72) * 0.14;
  float w2 = sin(p.x * 0.75 - p.y * 0.52 + t * 1.65) * 0.065;
  float w3 = cos(p.y * 1.35 + p.x * 0.45 - t * 2.1) * 0.032;
  return w1 + w2 + w3;
}

void main() {
  vUv = uv;
  vec3 pos = position;
  float h = waveElevation(pos.xz, uTime);
  pos.y += h;

  float eps = 0.15;
  float hx = waveElevation(pos.xz + vec2(eps, 0.0), uTime);
  float hz = waveElevation(pos.xz + vec2(0.0, eps), uTime);
  vec3 localNormal = normalize(vec3(h - hx, eps, h - hz));

  vWaveHeight = h;
  vWaveNormal = normalize(mat3(modelMatrix) * localNormal);
  vec4 worldPos = modelMatrix * vec4(pos, 1.0);
  vWorldPos = worldPos.xyz;
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}`,
    fragmentShader: `
uniform float uTime;
uniform vec3 uDeepColor;
uniform vec3 uShallowColor;
uniform vec3 uShimmerColor;
uniform vec3 uFoamColor;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWaveNormal;
varying float vWaveHeight;

float waterHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

void main() {
  vec3 N = normalize(vWaveNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  vec3 L = normalize(vec3(-0.4, 0.45, -0.8));

  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 3.2);
  float heightMix = smoothstep(-0.14, 0.18, vWaveHeight);
  vec3 waterCol = mix(uDeepColor, uShallowColor, heightMix * 0.72 + fresnel * 0.35);

  // Moonlight / twilight specular shimmer
  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 48.0);
  float sparkleNoise = waterHash(floor(vWorldPos.xz * 2.5 + vec2(uTime * 0.6, -uTime * 0.4)));
  float shimmer = spec * (0.65 + 0.75 * sparkleNoise);
  waterCol += uShimmerColor * shimmer * 0.9;

  // Painterly seafoam hints on crests and shoreline edge
  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float shoreFoam = (1.0 - smoothstep(0.0, 0.06, edgeDist)) * (0.45 + 0.55 * sin(vUv.x * 40.0 + uTime * 2.0));
  float crestFoam = smoothstep(0.11, 0.21, vWaveHeight + (sparkleNoise - 0.5) * 0.06);
  float foam = clamp(max(crestFoam * 0.55, shoreFoam * 0.65), 0.0, 1.0);
  waterCol = mix(waterCol, uFoamColor, foam * 0.68);

  // Subtle painted surface stroke modulation
  float stroke = sin(vWorldPos.x * 3.2 + sin(vWorldPos.z * 1.9 + uTime * 0.9)) * 0.03;
  waterCol += stroke;

  gl_FragColor = vec4(waterCol, 0.9);
}`,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'PainterlyOceanWater';

  return {
    mesh,
    update: (elapsed: number): void => {
      uniforms.uTime.value = elapsed;
    },
    dispose: (): void => {
      geometry.dispose();
      material.dispose();
    },
  };
}

export function createGodRayCone(opts: GodRayConeOptions): THREE.Mesh {
  const radiusTop = opts.radiusTop ?? 0.35;
  const radiusBottom = opts.radiusBottom ?? 2.2;
  const height = opts.height ?? 8.0;
  const opacity = opts.opacity ?? 0.22;

  const geometry = new THREE.CylinderGeometry(
    radiusTop,
    radiusBottom,
    height,
    24,
    1,
    true,
  );

  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(opts.color) },
      uOpacity: { value: opacity },
    },
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    vertexShader: `
varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vUv = uv;
  vec4 worldPos = modelMatrix * vec4(position, 1.0);
  vWorldPos = worldPos.xyz;
  vNormalWorld = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * worldPos;
}`,
    fragmentShader: `
uniform vec3 uColor;
uniform float uOpacity;

varying vec2 vUv;
varying vec3 vNormalWorld;
varying vec3 vWorldPos;

void main() {
  vec3 viewDir = normalize(cameraPosition - vWorldPos);
  float edgeFade = pow(abs(dot(normalize(vNormalWorld), viewDir)), 1.65);

  float topFade = smoothstep(1.0, 0.72, vUv.y);
  float bottomFade = smoothstep(0.0, 0.38, vUv.y);
  float verticalFade = topFade * bottomFade;

  float radialStreaks = 0.8 + 0.2 * sin(vUv.x * 37.699);
  float alpha = edgeFade * verticalFade * radialStreaks * uOpacity;

  gl_FragColor = vec4(uColor, alpha);
}`,
  });

  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'GodRayCone';
  return mesh;
}

export function createEmissiveGlowMaterial(
  color: number,
  intensity = 1.6,
): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: new THREE.Color(color),
    emissiveIntensity: intensity,
    roughness: 0.25,
    metalness: 0.1,
    toneMapped: false,
  });
}
