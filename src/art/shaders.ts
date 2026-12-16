import * as THREE from 'three';
import type { SkyPreset } from '../types/scene';
import {
  attachRealPbrToMaterial,
  getTexture,
  type PainterlyTextureId,
} from './textures';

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

  const customMeta = opts.customTexture?.userData as
    | {
        painterlyTextureId?: PainterlyTextureId;
        repeatX?: number;
        repeatY?: number;
      }
    | undefined;
  const pbrTextureId = opts.textureId ?? customMeta?.painterlyTextureId;
  if (pbrTextureId !== undefined) {
    const repeatX = customMeta?.repeatX ?? map?.repeat.x ?? 1;
    const repeatY = customMeta?.repeatY ?? map?.repeat.y ?? 1;
    attachRealPbrToMaterial(material, pbrTextureId, repeatX, repeatY);
  }

  const painterlyUniforms = {
    uRimColor: { value: new THREE.Color(opts.rimColor ?? 0xffbe88) },
    uRimStrength: { value: (opts.rimStrength ?? 0.28) * 1.12 },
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

  material.customProgramCacheKey = () => 'painterly_standard_v2';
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
        '#include <fog_fragment>',
        `{
  vec3 pViewDir = normalize(vViewPosition + vec3(0.0, 0.0, 1e-5));
  vec3 pNormal = normalize(normal + vec3(0.0, 1e-5, 0.0));
  float pFresnel = pow(max(1.0 - clamp(abs(dot(pNormal, pViewDir)), 0.0, 1.0), 0.0001), 2.3);
  gl_FragColor.rgb += uRimColor * pFresnel * uRimStrength;

  float pLuma = dot(gl_FragColor.rgb, vec3(0.2126, 0.7152, 0.0722));
  float pShadowMask = pow(max(1.0 - clamp(pLuma, 0.0, 1.0), 0.0001), 2.2);
  gl_FragColor.rgb += mix(vec3(0.018, 0.014, 0.022), uRimColor * 0.032, 0.45) * pShadowMask;

  float brushWave = sin(vPainterlyWorldPos.x * 9.0 + vPainterlyWorldPos.y * 5.0 + vPainterlyWorldPos.z * 7.0);
  float paperNoise = painterlyHash(floor(gl_FragCoord.xy * 0.5)) - 0.5;
  float tonalShift = (brushWave * 0.35 + paperNoise * 0.65) * 0.045;
  gl_FragColor.rgb = clamp(gl_FragColor.rgb * (1.0 + tonalShift), 0.0, 4.0);
}
#include <fog_fragment>`,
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
    fog: false,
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
  float sunDot = max(dot(dir, normalize(uSunDir)), 0.0001);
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
    uSkyHorizonColor: { value: new THREE.Color(0x526b8c) },
    uSkyZenithColor: { value: new THREE.Color(0x16243b) },
    uLighthouseColor: { value: new THREE.Color(0xffcf7e) },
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
uniform vec3 uSkyHorizonColor;
uniform vec3 uSkyZenithColor;
uniform vec3 uLighthouseColor;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vWaveNormal;
varying float vWaveHeight;

float waterHash(vec2 p) {
  p = fract(p * vec2(127.1, 311.7));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

float waterNoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  float a = waterHash(i);
  float b = waterHash(i + vec2(1.0, 0.0));
  float c = waterHash(i + vec2(0.0, 1.0));
  float d = waterHash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
}

void main() {
  // Micro-ripple normal perturbation for painterly glints
  float rippleA = waterNoise(vWorldPos.xz * 1.9 + vec2(uTime * 0.45, -uTime * 0.32));
  float rippleB = waterNoise(vWorldPos.xz * 3.7 - vec2(uTime * 0.55, uTime * 0.4));
  vec3 rippleOffset = vec3((rippleA - 0.5) * 0.16, 0.0, (rippleB - 0.5) * 0.16);
  vec3 N = normalize(vWaveNormal + rippleOffset + vec3(0.0, 1e-5, 0.0));
  vec3 V = normalize(cameraPosition - vWorldPos + vec3(0.0, 0.0, 1e-5));

  // Fresnel sky reflection tinting
  float fresnel = clamp(0.04 + 0.96 * pow(max(1.0 - clamp(dot(N, V), 0.0, 1.0), 0.0001), 3.6), 0.0, 1.0);
  vec3 reflDir = reflect(-V, N);
  vec3 skyRefl = mix(
    uSkyHorizonColor,
    uSkyZenithColor,
    smoothstep(0.0, 0.52, clamp(reflDir.y, 0.0, 1.0))
  );

  float heightMix = smoothstep(-0.14, 0.18, vWaveHeight);
  vec3 waterCol = mix(uDeepColor, uShallowColor, heightMix * 0.72 + fresnel * 0.28);
  waterCol = mix(waterCol, skyRefl, fresnel * 0.56);

  // Layered moonlight specular shimmer
  vec3 L = normalize(vec3(-0.4, 0.45, -0.8));
  vec3 H = normalize(L + V);
  float ndh = max(dot(N, H), 0.0001);
  float moonBroad = pow(ndh, 22.0);
  float moonCrisp = pow(ndh, 96.0);
  float sparkleMask = smoothstep(0.42, 0.88, rippleA * 0.55 + rippleB * 0.45);
  float moonShimmer = moonBroad * 0.32 + moonCrisp * (0.75 + 0.95 * sparkleMask);
  waterCol += uShimmerColor * moonShimmer * 0.92;

  // Rotating lighthouse specular sweep across waves
  float sweepAngle = uTime * 0.48;
  vec2 sweepDir2D = vec2(sin(sweepAngle), cos(sweepAngle));
  vec3 LBeacon = normalize(vec3(sweepDir2D.x * 0.85, 0.24, sweepDir2D.y * 0.85));
  vec3 HBeacon = normalize(LBeacon + V);
  float beaconNdh = max(dot(N, HBeacon), 0.0001);
  float beaconAlign = pow(
    max(dot(normalize(vWorldPos.xz + vec2(0.001, 0.001)), sweepDir2D), 0.0001),
    5.0
  );
  float beaconSpec = (pow(beaconNdh, 18.0) * 0.28 + pow(beaconNdh, 72.0) * 0.85)
    * (0.35 + 0.65 * beaconAlign)
    * (0.65 + 0.55 * sparkleMask);
  waterCol += uLighthouseColor * beaconSpec;

  // Painterly seafoam hints on crests and subtle shoreline foam crests
  float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
  float foamNoise = waterNoise(vWorldPos.xz * 1.45 + vec2(uTime * 0.35, -uTime * 0.25));
  float shoreBand = 1.0 - smoothstep(0.0, 0.075, edgeDist);
  float shoreRipples = 0.5 + 0.5 * sin(edgeDist * 56.0 - uTime * 2.2 + foamNoise * 3.4);
  float shoreFoam = shoreBand * (0.38 + 0.62 * shoreRipples * (0.55 + 0.45 * foamNoise));
  float crestFoam = smoothstep(0.095, 0.2, vWaveHeight + (foamNoise - 0.5) * 0.07)
    * (0.55 + 0.45 * rippleB);
  float foam = clamp(max(crestFoam * 0.52, shoreFoam * 0.68), 0.0, 1.0);
  waterCol = mix(waterCol, uFoamColor, foam * 0.64);

  // Subtle painted surface stroke modulation
  float stroke = sin(vWorldPos.x * 3.2 + sin(vWorldPos.z * 1.9 + uTime * 0.9)) * 0.028;
  waterCol += stroke;

  float alpha = mix(0.86, 0.96, clamp(fresnel * 0.6 + foam * 0.5, 0.0, 1.0));
  gl_FragColor = vec4(waterCol, alpha);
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
  vec3 viewDir = normalize(cameraPosition - vWorldPos + vec3(0.0, 0.0, 1e-5));
  vec3 normWorld = normalize(vNormalWorld + vec3(0.0, 1e-5, 0.0));
  float edgeFade = pow(max(abs(dot(normWorld, viewDir)), 0.0001), 1.65);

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
