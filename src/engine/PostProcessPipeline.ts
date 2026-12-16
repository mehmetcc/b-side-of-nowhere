import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import type { SkyPreset } from '../types';

interface MoodGradePreset {
  warmth: number;
  shadowTint: THREE.Vector3;
  highlightTint: THREE.Vector3;
  saturation: number;
  contrast: number;
  vignetteStrength: number;
}

const MOOD_PRESETS: Record<SkyPreset, MoodGradePreset> = {
  golden_hour: {
    warmth: 0.36,
    shadowTint: new THREE.Vector3(0.016, 0.021, 0.035),
    highlightTint: new THREE.Vector3(1.1, 1.01, 0.85),
    saturation: 1.08,
    contrast: 1.03,
    vignetteStrength: 0.22,
  },
  neon_club: {
    warmth: -0.1,
    shadowTint: new THREE.Vector3(0.022, 0.007, 0.036),
    highlightTint: new THREE.Vector3(1.05, 0.94, 1.08),
    saturation: 1.11,
    contrast: 1.06,
    vignetteStrength: 0.27,
  },
  indigo_rain: {
    warmth: -0.34,
    shadowTint: new THREE.Vector3(0.006, 0.014, 0.034),
    highlightTint: new THREE.Vector3(0.91, 0.96, 1.07),
    saturation: 0.94,
    contrast: 1.04,
    vignetteStrength: 0.25,
  },
  red_darkroom: {
    warmth: 0.26,
    shadowTint: new THREE.Vector3(0.036, 0.006, 0.008),
    highlightTint: new THREE.Vector3(1.07, 0.88, 0.84),
    saturation: 1.06,
    contrast: 1.07,
    vignetteStrength: 0.29,
  },
  storm_twilight: {
    warmth: -0.22,
    shadowTint: new THREE.Vector3(0.012, 0.018, 0.036),
    highlightTint: new THREE.Vector3(0.92, 0.97, 1.07),
    saturation: 1.02,
    contrast: 1.07,
    vignetteStrength: 0.3,
  },
};

const SanitizeHdrShader = {
  name: 'SanitizeHdrShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    varying vec2 vUv;

    float safeChannel(float x) {
      // Zero NaN/Inf/negative values before UnrealBloomPass mipmap blurring.
      return (x >= 0.0 && x <= 12.0) ? x : (x > 12.0 ? 12.0 : 0.0);
    }

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 safeRgb = vec3(
        safeChannel(texel.r),
        safeChannel(texel.g),
        safeChannel(texel.b)
      );
      float safeA = (texel.a >= 0.0 && texel.a <= 1.0) ? texel.a : 1.0;
      gl_FragColor = vec4(safeRgb, safeA);
    }
  `,
};

const PainterlyGradeShader = {
  name: 'PainterlyGradeShader',
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    uResolution: { value: new THREE.Vector2(1280, 720) },
    uTime: { value: 0 },
    uRewindIntensity: { value: 0 },
    uPaperGrain: { value: 1.0 },
    uWarmth: { value: MOOD_PRESETS.golden_hour.warmth },
    uShadowTint: { value: MOOD_PRESETS.golden_hour.shadowTint.clone() },
    uHighlightTint: { value: MOOD_PRESETS.golden_hour.highlightTint.clone() },
    uSaturation: { value: MOOD_PRESETS.golden_hour.saturation },
    uContrast: { value: MOOD_PRESETS.golden_hour.contrast },
    uVignetteStrength: { value: MOOD_PRESETS.golden_hour.vignetteStrength },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uRewindIntensity;
    uniform float uPaperGrain;
    uniform float uWarmth;
    uniform vec3 uShadowTint;
    uniform vec3 uHighlightTint;
    uniform float uSaturation;
    uniform float uContrast;
    uniform float uVignetteStrength;

    varying vec2 vUv;

    float hash12(vec2 p) {
      vec3 p3 = fract(vec3(p.xyx) * 0.1031);
      p3 += dot(p3, p3.yzx + 33.33);
      return fract((p3.x + p3.y) * p3.z);
    }

    void main() {
      vec2 uv = vUv;
      float rew = clamp(uRewindIntensity, 0.0, 1.0);

      // VHS horizontal tracking wave + radial chromatic aberration when rewinding
      vec2 sampleUv = uv;
      float bandMask = 0.0;
      if (rew > 0.001) {
        float trackingY = fract(uTime * 0.58);
        float distToBand = abs(uv.y - trackingY);
        distToBand = min(distToBand, 1.0 - distToBand);
        bandMask = smoothstep(0.085, 0.0, distToBand);

        float jitterWave = sin(uv.y * 44.0 + uTime * 29.0) * 0.0042;
        float bandTear = sin(uv.y * 190.0 - uTime * 54.0) * 0.014 * bandMask;
        sampleUv.x = clamp(uv.x + (jitterWave + bandTear) * rew, 0.001, 0.999);
      }

      vec4 baseSample = texture2D(tDiffuse, sampleUv);
      vec3 color = baseSample.rgb;

      if (rew > 0.001) {
        vec2 fromCenter = sampleUv - vec2(0.5);
        float ca = (0.0028 + 0.0095 * length(fromCenter) + 0.0085 * bandMask) * rew;
        float rChan = texture2D(tDiffuse, vec2(clamp(sampleUv.x + ca, 0.001, 0.999), sampleUv.y)).r;
        float bChan = texture2D(tDiffuse, vec2(clamp(sampleUv.x - ca, 0.001, 0.999), sampleUv.y)).b;
        color = vec3(rChan, color.g, bChan);

        // Magenta / cyan analog tape chroma shift & scanline shimmer
        float scan = sin(uv.y * max(uResolution.y, 360.0) * 0.85 + uTime * 16.0);
        vec3 magentaCyan = mix(vec3(1.13, 0.87, 1.15), vec3(0.86, 1.08, 1.14), 0.5 + 0.5 * sin(uv.y * 18.0 - uTime * 9.0));
        color = mix(color, color * magentaCyan, rew * 0.42);
        color += vec3(0.04, -0.02, 0.05) * scan * rew * 0.45;
        color += vec3(0.11, 0.04, 0.12) * bandMask * rew * 0.55;
      }

      // Subtle 35mm film halation around bright backlit highlights
      vec2 texel = vec2(1.0) / max(uResolution, vec2(1.0));
      vec2 haloOffset = texel * 4.5;
      vec3 h1 = texture2D(tDiffuse, clamp(sampleUv + vec2( haloOffset.x,  haloOffset.y * 0.6), 0.001, 0.999)).rgb;
      vec3 h2 = texture2D(tDiffuse, clamp(sampleUv + vec2(-haloOffset.x,  haloOffset.y * 0.6), 0.001, 0.999)).rgb;
      vec3 h3 = texture2D(tDiffuse, clamp(sampleUv + vec2( haloOffset.x * 0.6, -haloOffset.y), 0.001, 0.999)).rgb;
      vec3 h4 = texture2D(tDiffuse, clamp(sampleUv + vec2(-haloOffset.x * 0.6, -haloOffset.y), 0.001, 0.999)).rgb;
      vec3 haloAvg = (h1 + h2 + h3 + h4) * 0.25;
      float haloLuma = dot(haloAvg, vec3(0.2126, 0.7152, 0.0722));
      float haloMask = smoothstep(0.68, 1.02, haloLuma);
      vec3 halationTint = mix(vec3(0.95, 0.68, 0.58), vec3(1.0, 0.58, 0.28), clamp(uWarmth * 0.5 + 0.5, 0.0, 1.0));
      color += haloAvg * halationTint * haloMask * 0.075;

      // Per-act painterly color grading (warmth/coolness + split toning)
      float luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      float warmthWeight = mix(0.35, 1.0, clamp(luma * 1.25, 0.0, 1.0));
      color.r += uWarmth * 0.040 * warmthWeight;
      color.g += max(uWarmth, 0.0) * 0.010 * warmthWeight;
      color.b -= uWarmth * 0.040 * warmthWeight;

      float shadowMask = pow(max(1.0 - clamp(luma, 0.0, 1.0), 0.0001), 1.65);
      float highlightMask = pow(max(clamp(luma, 0.0, 1.0), 0.0001), 1.35);
      color += uShadowTint * shadowMask;
      color *= mix(vec3(1.0), uHighlightTint, highlightMask * 0.62);

      luma = dot(color, vec3(0.2126, 0.7152, 0.0722));
      color = mix(vec3(luma), color, uSaturation);
      color = (color - 0.5) * uContrast + 0.5;

      // Subtle vignette
      float vigDist = length((uv - 0.5) * vec2(1.04, 0.92));
      float vignette = smoothstep(0.34, 0.94, vigDist);
      color *= 1.0 - vignette * uVignetteStrength;

      // Cold-press paper / film grain
      if (uPaperGrain > 0.5) {
        vec2 px = uv * max(uResolution, vec2(1.0));
        float paperFiber = (hash12(floor(px * 0.72)) - 0.5) * 0.017;
        float filmSpeck = (hash12(floor(px) + fract(uTime * 13.7) * 97.0) - 0.5) * 0.021;
        color += paperFiber + filmSpeck;
      }

      if (rew > 0.001) {
        float tapeNoise = (hash12(uv * max(uResolution, vec2(1.0)) + fract(uTime * 41.3) * 143.0) - 0.5);
        color += tapeNoise * (0.045 + 0.075 * bandMask) * rew;
      }

      gl_FragColor = vec4(clamp(color, 0.0, 1.0), baseSample.a);
    }
  `,
};

export class PostProcessPipeline {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly composer: EffectComposer;
  private readonly renderPass: RenderPass;
  private readonly sanitizePass: ShaderPass;
  private readonly bloomPass: UnrealBloomPass;
  private readonly outputPass: OutputPass;
  private readonly gradePass: ShaderPass;

  private targetMood: MoodGradePreset = MOOD_PRESETS.golden_hour;
  private elapsed = 0;
  private lastRenderAt = 0;
  private disposed = false;

  constructor(
    renderer: THREE.WebGLRenderer,
    scene: THREE.Scene,
    camera: THREE.Camera,
  ) {
    this.renderer = renderer;

    const size = renderer.getSize(new THREE.Vector2());
    const width = Math.max(1, size.x);
    const height = Math.max(1, size.y);
    const halfW = Math.max(1, Math.floor(width * 0.5));
    const halfH = Math.max(1, Math.floor(height * 0.5));

    // Disable MSAA (samples: 0) on composer render targets so multi-pass
    // HalfFloat post-processing does not multiply fragment fill-rate 4x.
    const composerTarget = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      samples: 0,
    });
    this.composer = new EffectComposer(renderer, composerTarget);
    this.renderPass = new RenderPass(scene, camera);
    this.sanitizePass = new ShaderPass(SanitizeHdrShader);

    // Half-resolution bloom preserves glow softness at 1/4th the fragment cost.
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(halfW, halfH),
      0.32,
      0.58,
      0.78,
    );

    this.outputPass = new OutputPass();
    this.gradePass = new ShaderPass(PainterlyGradeShader);
    this.gradePass.uniforms.uResolution.value.set(width, height);

    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.sanitizePass);
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(this.outputPass);
    this.composer.addPass(this.gradePass);

    this.setMood('golden_hour', true);
    this.lastRenderAt = typeof performance !== 'undefined' ? performance.now() : Date.now();
  }

  public setMood(preset: SkyPreset, immediate = false): void {
    const next = MOOD_PRESETS[preset] ?? MOOD_PRESETS.golden_hour;
    this.targetMood = next;

    if (immediate) {
      const u = this.gradePass.uniforms;
      u.uWarmth.value = next.warmth;
      (u.uShadowTint.value as THREE.Vector3).copy(next.shadowTint);
      (u.uHighlightTint.value as THREE.Vector3).copy(next.highlightTint);
      u.uSaturation.value = next.saturation;
      u.uContrast.value = next.contrast;
      u.uVignetteStrength.value = next.vignetteStrength;
    }
  }

  public setRewindIntensity(v: number): void {
    const clamped = Number.isFinite(v) ? THREE.MathUtils.clamp(v, 0, 1) : 0;
    this.gradePass.uniforms.uRewindIntensity.value = clamped;
  }

  public setPaperGrain(enabled: boolean): void {
    this.gradePass.uniforms.uPaperGrain.value = enabled ? 1.0 : 0.0;
  }

  public setBloomEnabled(enabled: boolean): void {
    if (this.disposed) return;
    this.bloomPass.enabled = enabled;
  }

  public setQuality(q: 'high' | 'medium'): void {
    if (this.disposed) return;
    this.composer.setPixelRatio(this.renderer.getPixelRatio());
    this.bloomPass.strength = q === 'high' ? 0.32 : 0.22;
    this.bloomPass.radius = q === 'high' ? 0.58 : 0.45;
    this.bloomPass.threshold = 0.78;
  }

  public setSize(w: number, h: number): void {
    if (this.disposed) return;
    const safeW = Math.max(1, Math.floor(w));
    const safeH = Math.max(1, Math.floor(h));
    this.composer.setSize(safeW, safeH);
    this.bloomPass.setSize(
      Math.max(1, Math.floor(safeW * 0.5)),
      Math.max(1, Math.floor(safeH * 0.5)),
    );
    this.gradePass.uniforms.uResolution.value.set(safeW, safeH);
  }

  public render(dt?: number): void {
    if (this.disposed) return;

    const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
    const stepDt =
      dt !== undefined
        ? Math.min(Math.max(dt, 0), 0.1)
        : Math.min(Math.max((now - this.lastRenderAt) / 1000, 0), 0.1);
    this.lastRenderAt = now;
    this.elapsed += stepDt;

    const u = this.gradePass.uniforms;
    u.uTime.value = this.elapsed;

    // Smoothly interpolate mood color grading
    const alpha = stepDt > 0 ? 1 - Math.exp(-stepDt * 4.5) : 1;
    u.uWarmth.value = THREE.MathUtils.lerp(u.uWarmth.value as number, this.targetMood.warmth, alpha);
    (u.uShadowTint.value as THREE.Vector3).lerp(this.targetMood.shadowTint, alpha);
    (u.uHighlightTint.value as THREE.Vector3).lerp(this.targetMood.highlightTint, alpha);
    u.uSaturation.value = THREE.MathUtils.lerp(
      u.uSaturation.value as number,
      this.targetMood.saturation,
      alpha,
    );
    u.uContrast.value = THREE.MathUtils.lerp(
      u.uContrast.value as number,
      this.targetMood.contrast,
      alpha,
    );
    u.uVignetteStrength.value = THREE.MathUtils.lerp(
      u.uVignetteStrength.value as number,
      this.targetMood.vignetteStrength,
      alpha,
    );

    this.composer.render(stepDt);
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.renderPass.dispose();
    this.sanitizePass.dispose();
    this.bloomPass.dispose();
    this.outputPass.dispose();
    this.gradePass.dispose();
    this.composer.dispose();
  }
}
