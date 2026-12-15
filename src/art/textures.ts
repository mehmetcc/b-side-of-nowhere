import * as THREE from 'three';
import type { CharacterId } from '../types/story';

export type PainterlyTextureId =
  | 'wood_floor'
  | 'wood_porch'
  | 'wood_pier'
  | 'autumn_brick'
  | 'club_brick'
  | 'plaster_warm'
  | 'wallpaper_stripes'
  | 'vinyl_groove'
  | 'car_red_lacquer'
  | 'asphalt_wet'
  | 'autumn_grass'
  | 'denim_fabric'
  | 'leather_jacket'
  | 'amp_grill'
  | 'amp_tolex'
  | 'ocean_surface'
  | 'lighthouse_stripe'
  | 'notebook_paper'
  | 'darkroom_tile'
  | 'concrete_rooftop'
  | 'rusty_metal'
  | 'velvet_curtain'
  | 'stage_wood'
  | 'radio_panel'
  | 'poster_static'
  | 'poster_feedback'
  | 'poster_bside';

type Rng = () => number;
type RgbTuple = [number, number, number];
type TexturePainter = (
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
) => void;

const FALLBACK_COLORS: Record<PainterlyTextureId, RgbTuple> = {
  wood_floor: [138, 92, 58],
  wood_porch: [116, 88, 66],
  wood_pier: [94, 86, 80],
  autumn_brick: [148, 74, 52],
  club_brick: [68, 44, 52],
  plaster_warm: [218, 194, 158],
  wallpaper_stripes: [152, 162, 138],
  vinyl_groove: [24, 24, 28],
  car_red_lacquer: [164, 34, 38],
  asphalt_wet: [42, 46, 58],
  autumn_grass: [128, 98, 52],
  denim_fabric: [58, 78, 114],
  leather_jacket: [38, 30, 32],
  amp_grill: [148, 136, 118],
  amp_tolex: [32, 32, 36],
  ocean_surface: [28, 58, 86],
  lighthouse_stripe: [188, 66, 56],
  notebook_paper: [236, 228, 206],
  darkroom_tile: [88, 24, 28],
  concrete_rooftop: [108, 108, 114],
  rusty_metal: [122, 68, 46],
  velvet_curtain: [112, 24, 42],
  stage_wood: [86, 56, 38],
  radio_panel: [56, 52, 48],
  poster_static: [34, 28, 42],
  poster_feedback: [164, 44, 52],
  poster_bside: [28, 44, 58],
};

const CHARACTER_FALLBACK_COLORS: Record<CharacterId, RgbTuple> = {
  peyton: [232, 198, 178],
  jude: [204, 156, 128],
  sloane: [224, 190, 174],
  cole: [226, 184, 156],
  mara: [166, 114, 86],
  julian: [214, 182, 162],
  elena: [228, 206, 198],
};

const baseTextureCache = new Map<PainterlyTextureId, THREE.Texture>();
const repeatedTextureCache = new Map<string, THREE.Texture>();
const faceTextureCache = new Map<CharacterId, THREE.Texture>();
const trackedTextures = new Set<THREE.Texture>();

export interface PbrTextureBundle {
  map: THREE.Texture;
  normalMap?: THREE.Texture;
  roughnessMap?: THREE.Texture;
}

const PBR_TEXTURE_IDS = new Set<PainterlyTextureId>([
  'wood_floor',
  'wood_pier',
  'wood_porch',
  'autumn_brick',
  'club_brick',
  'asphalt_wet',
  'autumn_grass',
  'concrete_rooftop',
  'plaster_warm',
  'leather_jacket',
  'denim_fabric',
  'rusty_metal',
  'darkroom_tile',
]);

interface LoadedPbrBase {
  map: THREE.Texture | null;
  normalMap: THREE.Texture | null;
  roughnessMap: THREE.Texture | null;
}

const pbrBaseCache = new Map<PainterlyTextureId, LoadedPbrBase>();
const pbrLoadPromises = new Map<PainterlyTextureId, Promise<LoadedPbrBase | null>>();
const pbrRepeatedCache = new Map<string, THREE.Texture>();
const artImageLoadPromises = new Map<string, Promise<HTMLImageElement | null>>();
let sharedTextureLoader: THREE.TextureLoader | null = null;
let disposeGeneration = 0;

function isBrowserImageEnvironment(): boolean {
  return typeof document !== 'undefined' && typeof Image !== 'undefined';
}

function getTextureLoader(): THREE.TextureLoader {
  if (!sharedTextureLoader) {
    sharedTextureLoader = new THREE.TextureLoader();
  }
  return sharedTextureLoader;
}

function configureLoadedTexture(
  tex: THREE.Texture,
  colorSpace: THREE.ColorSpace,
  repeatX = 1,
  repeatY = 1,
): THREE.Texture {
  tex.colorSpace = colorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = 8;
  tex.needsUpdate = true;
  return tex;
}

function loadSingleTexture(
  url: string,
  colorSpace: THREE.ColorSpace,
  gen: number,
): Promise<THREE.Texture | null> {
  return new Promise((resolve) => {
    try {
      const loader = getTextureLoader();
      loader.load(
        url,
        (tex) => {
          if (gen !== disposeGeneration) {
            tex.dispose();
            resolve(null);
            return;
          }
          configureLoadedTexture(tex, colorSpace, 1, 1);
          trackedTextures.add(tex);
          resolve(tex);
        },
        undefined,
        () => {
          resolve(null);
        },
      );
    } catch {
      resolve(null);
    }
  });
}

function loadPbrBase(id: PainterlyTextureId): Promise<LoadedPbrBase | null> {
  if (!PBR_TEXTURE_IDS.has(id) || !isBrowserImageEnvironment()) {
    return Promise.resolve(null);
  }

  const cachedBase = pbrBaseCache.get(id);
  if (cachedBase) {
    return Promise.resolve(cachedBase);
  }

  const existingPromise = pbrLoadPromises.get(id);
  if (existingPromise) {
    return existingPromise;
  }

  const gen = disposeGeneration;
  const basePath = `./textures/${id}`;
  const promise = Promise.all([
    loadSingleTexture(`${basePath}/diff.jpg`, THREE.SRGBColorSpace, gen),
    loadSingleTexture(`${basePath}/nor.jpg`, THREE.NoColorSpace, gen),
    loadSingleTexture(`${basePath}/rough.jpg`, THREE.NoColorSpace, gen),
  ]).then(([map, normalMap, roughnessMap]) => {
    if (gen !== disposeGeneration) {
      map?.dispose();
      normalMap?.dispose();
      roughnessMap?.dispose();
      return null;
    }
    if (!map && !normalMap && !roughnessMap) {
      return null;
    }
    const base: LoadedPbrBase = { map, normalMap, roughnessMap };
    pbrBaseCache.set(id, base);
    return base;
  });

  pbrLoadPromises.set(id, promise);
  return promise;
}

function getRepeatedPbrVariant(
  id: PainterlyTextureId,
  kind: 'diff' | 'nor' | 'rough',
  baseTex: THREE.Texture,
  repeatX: number,
  repeatY: number,
): THREE.Texture {
  if (repeatX === 1 && repeatY === 1) {
    baseTex.wrapS = THREE.RepeatWrapping;
    baseTex.wrapT = THREE.RepeatWrapping;
    baseTex.repeat.set(1, 1);
    baseTex.anisotropy = 8;
    return baseTex;
  }

  const cacheKey = `${id}:${kind}:${repeatX}:${repeatY}`;
  const existing = pbrRepeatedCache.get(cacheKey);
  if (existing) {
    return existing;
  }

  const cloned = baseTex.clone();
  cloned.colorSpace = baseTex.colorSpace;
  cloned.wrapS = THREE.RepeatWrapping;
  cloned.wrapT = THREE.RepeatWrapping;
  cloned.repeat.set(repeatX, repeatY);
  cloned.anisotropy = 8;
  cloned.needsUpdate = true;
  pbrRepeatedCache.set(cacheKey, cloned);
  trackedTextures.add(cloned);
  return cloned;
}

function loadArtImageElement(url: string): Promise<HTMLImageElement | null> {
  if (!isBrowserImageEnvironment()) {
    return Promise.resolve(null);
  }
  const existing = artImageLoadPromises.get(url);
  if (existing) {
    return existing;
  }

  const gen = disposeGeneration;
  const promise = new Promise<HTMLImageElement | null>((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        if (gen !== disposeGeneration) {
          resolve(null);
          return;
        }
        resolve(img);
      };
      img.onerror = () => {
        resolve(null);
      };
      img.src = url;
    } catch {
      resolve(null);
    }
  });

  artImageLoadPromises.set(url, promise);
  return promise;
}

export function loadArtImageTexture(
  url: string,
  fallback: THREE.Texture,
): THREE.Texture {
  if (!isBrowserImageEnvironment()) {
    return fallback;
  }

  let disposed = false;
  const gen = disposeGeneration;
  fallback.addEventListener('dispose', () => {
    disposed = true;
  });

  void loadArtImageElement(url).then((img) => {
    if (!img || disposed || gen !== disposeGeneration) {
      return;
    }
    fallback.image = img;
    fallback.colorSpace = THREE.SRGBColorSpace;
    fallback.anisotropy = 8;
    fallback.needsUpdate = true;
  });

  return fallback;
}

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): Rng {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function tryCreateCanvas(
  width: number,
  height: number,
): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } | null {
  if (typeof document === 'undefined') {
    return null;
  }
  try {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return null;
    }
    return { canvas, ctx };
  } catch {
    return null;
  }
}

function createFallbackTexture(rgb: RgbTuple, alpha = 255): THREE.DataTexture {
  const data = new Uint8Array([rgb[0], rgb[1], rgb[2], alpha]);
  const texture = new THREE.DataTexture(data, 1, 1, THREE.RGBAFormat);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.needsUpdate = true;
  return texture;
}

function finalizeCanvasTexture(
  canvas: HTMLCanvasElement,
  repeat = true,
): THREE.CanvasTexture {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function pick<T>(items: readonly T[], rand: Rng): T {
  return items[Math.floor(rand() * items.length) % items.length];
}

function paintWatercolorWash(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
  baseTop: string,
  baseBottom: string,
  blooms: readonly string[],
  bloomCount: number,
): void {
  const bg = ctx.createLinearGradient(0, 0, w * 0.25, h);
  bg.addColorStop(0, baseTop);
  bg.addColorStop(1, baseBottom);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < bloomCount; i += 1) {
    const cx = rand() * w;
    const cy = rand() * h;
    const r = (0.14 + rand() * 0.34) * Math.max(w, h);
    const color = pick(blooms, rand);
    const grad = ctx.createRadialGradient(cx, cy, r * 0.08, cx, cy, r);
    grad.addColorStop(0, color);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalAlpha = 0.12 + rand() * 0.22;
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(
      cx,
      cy,
      r * (0.7 + rand() * 0.6),
      r * (0.6 + rand() * 0.6),
      rand() * Math.PI,
      0,
      Math.PI * 2,
    );
    ctx.fill();
    ctx.restore();
  }
}

function paintBrushStrokes(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
  opts: {
    count: number;
    colors: readonly string[];
    minLen: number;
    maxLen: number;
    minWidth: number;
    maxWidth: number;
    angle: number;
    angleJitter: number;
    alphaMin?: number;
    alphaMax?: number;
  },
): void {
  const alphaMin = opts.alphaMin ?? 0.08;
  const alphaMax = opts.alphaMax ?? 0.26;
  ctx.save();
  ctx.lineCap = 'round';
  for (let i = 0; i < opts.count; i += 1) {
    const x0 = rand() * w;
    const y0 = rand() * h;
    const len = opts.minLen + rand() * (opts.maxLen - opts.minLen);
    const theta = opts.angle + (rand() - 0.5) * 2 * opts.angleJitter;
    const x1 = x0 + Math.cos(theta) * len;
    const y1 = y0 + Math.sin(theta) * len;
    const cx = (x0 + x1) * 0.5 + (rand() - 0.5) * len * 0.22;
    const cy = (y0 + y1) * 0.5 + (rand() - 0.5) * len * 0.22;

    ctx.strokeStyle = pick(opts.colors, rand);
    ctx.lineWidth = opts.minWidth + rand() * (opts.maxWidth - opts.minWidth);
    ctx.globalAlpha = alphaMin + rand() * (alphaMax - alphaMin);
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.quadraticCurveTo(cx, cy, x1, y1);
    ctx.stroke();
  }
  ctx.restore();
}

function paintGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
  count: number,
  darkAlpha = 0.09,
  lightAlpha = 0.07,
): void {
  ctx.save();
  for (let i = 0; i < count; i += 1) {
    const x = rand() * w;
    const y = rand() * h;
    const size = 0.8 + rand() * 2.2;
    const isLight = rand() > 0.55;
    ctx.fillStyle = isLight ? '#fff6e8' : '#1b1418';
    ctx.globalAlpha = (isLight ? lightAlpha : darkAlpha) * (0.4 + rand() * 0.8);
    ctx.fillRect(x, y, size, size * (0.7 + rand() * 0.8));
  }
  ctx.restore();
}

function paintEdgeWear(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
  strength = 0.28,
): void {
  const vig = ctx.createRadialGradient(
    w * 0.5,
    h * 0.5,
    w * 0.22,
    w * 0.5,
    h * 0.5,
    w * 0.72,
  );
  vig.addColorStop(0, 'rgba(0,0,0,0)');
  vig.addColorStop(1, `rgba(18, 12, 16, ${strength.toFixed(3)})`);
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, w, h);

  ctx.save();
  ctx.strokeStyle = 'rgba(255, 240, 220, 0.08)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i += 1) {
    const edge = Math.floor(rand() * 4);
    const offset = rand() * w;
    const len = 8 + rand() * 26;
    ctx.beginPath();
    if (edge === 0) {
      ctx.moveTo(offset, 1);
      ctx.lineTo(offset + len, 2 + rand() * 3);
    } else if (edge === 1) {
      ctx.moveTo(offset, h - 1);
      ctx.lineTo(offset + len, h - 2 - rand() * 3);
    } else if (edge === 2) {
      ctx.moveTo(1, offset);
      ctx.lineTo(2 + rand() * 3, offset + len);
    } else {
      ctx.moveTo(w - 1, offset);
      ctx.lineTo(w - 2 - rand() * 3, offset + len);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function paintWoodPlanks(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
  opts: {
    baseA: string;
    baseB: string;
    grain: readonly string[];
    seam: string;
    highlight: string;
    planks: number;
    weathered: boolean;
  },
): void {
  paintWatercolorWash(ctx, w, h, rand, opts.baseA, opts.baseB, opts.grain, 12);
  const plankH = h / opts.planks;

  for (let p = 0; p < opts.planks; p += 1) {
    const y0 = p * plankH;
    ctx.save();
    ctx.fillStyle = pick(opts.grain, rand);
    ctx.globalAlpha = 0.14 + rand() * 0.14;
    ctx.fillRect(0, y0, w, plankH);

    // Grain fibers across plank
    for (let g = 0; g < 18; g += 1) {
      const gy = y0 + 2 + rand() * (plankH - 4);
      ctx.strokeStyle = rand() > 0.35 ? pick(opts.grain, rand) : opts.highlight;
      ctx.globalAlpha = 0.14 + rand() * 0.22;
      ctx.lineWidth = 0.8 + rand() * 2.2;
      ctx.beginPath();
      ctx.moveTo(0, gy);
      ctx.bezierCurveTo(
        w * 0.33,
        gy + (rand() - 0.5) * 6,
        w * 0.66,
        gy + (rand() - 0.5) * 6,
        w,
        gy + (rand() - 0.5) * 3,
      );
      ctx.stroke();
    }

    // Occasional wood knot
    if (rand() > 0.45) {
      const kx = w * (0.15 + rand() * 0.7);
      const ky = y0 + plankH * (0.28 + rand() * 0.44);
      for (let ring = 3; ring >= 1; ring -= 1) {
        ctx.strokeStyle = opts.seam;
        ctx.globalAlpha = 0.24;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.ellipse(kx, ky, ring * 4.5, ring * 2.1, 0.08, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    // Plank seam and worn bevel
    ctx.globalAlpha = 0.78;
    ctx.strokeStyle = opts.seam;
    ctx.lineWidth = opts.weathered ? 2.6 : 1.8;
    ctx.beginPath();
    ctx.moveTo(0, y0);
    ctx.lineTo(w, y0);
    ctx.stroke();

    ctx.globalAlpha = 0.22;
    ctx.strokeStyle = opts.highlight;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(0, y0 + 2);
    ctx.lineTo(w, y0 + 2);
    ctx.stroke();

    // Vertical end joint
    const jointX = ((p * 0.37 + 0.18 + rand() * 0.15) % 0.88 + 0.06) * w;
    ctx.globalAlpha = 0.65;
    ctx.strokeStyle = opts.seam;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(jointX, y0);
    ctx.lineTo(jointX, y0 + plankH);
    ctx.stroke();
    ctx.restore();
  }

  if (opts.weathered) {
    paintBrushStrokes(ctx, w, h, rand, {
      count: 65,
      colors: [opts.highlight, '#5c6669', '#3a342e'],
      minLen: 12,
      maxLen: 46,
      minWidth: 1.2,
      maxWidth: 3.4,
      angle: 0,
      angleJitter: 0.14,
      alphaMin: 0.07,
      alphaMax: 0.18,
    });
  }
  paintGrain(ctx, w, h, rand, 650, 0.11, 0.07);
}

function paintBrickWall(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
  opts: {
    mortar: string;
    bricks: readonly string[];
    soot: string;
    highlight: string;
    rows: number;
    cols: number;
  },
): void {
  ctx.fillStyle = opts.mortar;
  ctx.fillRect(0, 0, w, h);
  paintGrain(ctx, w, h, rand, 500, 0.12, 0.08);

  const rowH = h / opts.rows;
  const colW = w / opts.cols;
  const gap = 3.2;

  for (let r = 0; r < opts.rows; r += 1) {
    const offset = r % 2 === 1 ? colW * 0.5 : 0;
    for (let c = -1; c <= opts.cols; c += 1) {
      const bx = c * colW + offset + gap * 0.5;
      const by = r * rowH + gap * 0.5;
      const bw = colW - gap;
      const bh = rowH - gap;

      ctx.save();
      ctx.fillStyle = pick(opts.bricks, rand);
      ctx.beginPath();
      ctx.roundRect(bx, by, bw, bh, 2.5);
      ctx.fill();

      // Mottled brushwork inside each brick
      const innerGrad = ctx.createLinearGradient(bx, by, bx + bw, by + bh);
      innerGrad.addColorStop(0, opts.highlight);
      innerGrad.addColorStop(1, opts.soot);
      ctx.globalAlpha = 0.22 + rand() * 0.16;
      ctx.fillStyle = innerGrad;
      ctx.fillRect(bx + 1, by + 1, bw - 2, bh - 2);

      // Subtle top catchlight & bottom shadow
      ctx.globalAlpha = 0.2;
      ctx.strokeStyle = opts.highlight;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(bx + 2, by + 1.5);
      ctx.lineTo(bx + bw - 2, by + 1.5);
      ctx.stroke();

      ctx.globalAlpha = 0.3;
      ctx.strokeStyle = opts.soot;
      ctx.beginPath();
      ctx.moveTo(bx + 2, by + bh - 1);
      ctx.lineTo(bx + bw - 2, by + bh - 1);
      ctx.stroke();
      ctx.restore();
    }
  }

  paintWatercolorWash(ctx, w, h, rand, 'rgba(0,0,0,0)', 'rgba(0,0,0,0)', [opts.soot, opts.highlight], 8);
  paintEdgeWear(ctx, w, h, rand, 0.24);
}

function paintPosterArt(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  rand: Rng,
  title: string,
  subtitle: string,
  bg: string,
  accent: string,
  motif: 'waveform' | 'vinyl' | 'lightning',
): void {
  // Paper base & aged edges
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, w, h);

  paintWatercolorWash(
    ctx,
    w,
    h,
    rand,
    bg,
    '#141016',
    [accent, '#f2d9b1', '#1b1624'],
    14,
  );

  // Diagonal zine collage stripe
  ctx.save();
  ctx.fillStyle = accent;
  ctx.globalAlpha = 0.85;
  ctx.beginPath();
  ctx.moveTo(0, h * 0.14);
  ctx.lineTo(w, h * 0.08);
  ctx.lineTo(w, h * 0.23);
  ctx.lineTo(0, h * 0.29);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Halftone dot grid texture
  ctx.save();
  ctx.fillStyle = '#f5ecd8';
  for (let y = h * 0.34; y < h * 0.78; y += 12) {
    for (let x = 16; x < w - 16; x += 12) {
      const dist = Math.hypot(x - w * 0.5, y - h * 0.56);
      const r = Math.max(0.6, 2.8 - dist * 0.015);
      ctx.globalAlpha = 0.12 + rand() * 0.14;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();

  // Center emblem
  ctx.save();
  ctx.translate(w * 0.5, h * 0.55);
  if (motif === 'vinyl') {
    ctx.strokeStyle = '#f4ebd4';
    ctx.lineWidth = 3;
    for (let r = 24; r <= 70; r += 11) {
      ctx.globalAlpha = r === 70 ? 0.85 : 0.35;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.92;
    ctx.beginPath();
    ctx.arc(0, 0, 20, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(0, 0, 5, 0, Math.PI * 2);
    ctx.fill();
  } else if (motif === 'lightning') {
    ctx.fillStyle = accent;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.moveTo(12, -68);
    ctx.lineTo(-26, 4);
    ctx.lineTo(2, 4);
    ctx.lineTo(-14, 70);
    ctx.lineTo(32, -8);
    ctx.lineTo(4, -8);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f7efe0';
    ctx.lineWidth = 2.5;
    ctx.stroke();
  } else {
    ctx.strokeStyle = '#f7efe0';
    ctx.lineWidth = 3;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    for (let x = -96; x <= 96; x += 6) {
      const amp = Math.sin(x * 0.09) * 38 + Math.cos(x * 0.21) * 16;
      if (x === -96) {
        ctx.moveTo(x, amp);
      } else {
        ctx.lineTo(x, amp);
      }
    }
    ctx.stroke();
    ctx.strokeStyle = accent;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 58, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Punk zine typography
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#120e12';
  ctx.font = `900 ${Math.round(w * 0.11)}px "Courier New", monospace`;
  ctx.fillText(title.toUpperCase(), w * 0.5 + 2, h * 0.21 + 2, w * 0.88);
  ctx.fillStyle = '#fff5e4';
  ctx.fillText(title.toUpperCase(), w * 0.5, h * 0.21, w * 0.88);

  ctx.fillStyle = '#f3e7d1';
  ctx.font = `700 ${Math.round(w * 0.056)}px "Courier New", monospace`;
  ctx.fillText(subtitle.toUpperCase(), w * 0.5, h * 0.86, w * 0.86);

  // Bottom ticket strip
  ctx.strokeStyle = accent;
  ctx.lineWidth = 2.5;
  ctx.strokeRect(w * 0.1, h * 0.06, w * 0.8, h * 0.88);
  ctx.restore();

  // Masking tape corners
  ctx.save();
  ctx.fillStyle = 'rgba(232, 214, 172, 0.65)';
  ctx.translate(w * 0.09, h * 0.07);
  ctx.rotate(-0.45);
  ctx.fillRect(-18, -7, 36, 14);
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(232, 214, 172, 0.65)';
  ctx.translate(w * 0.91, h * 0.08);
  ctx.rotate(0.45);
  ctx.fillRect(-18, -7, 36, 14);
  ctx.restore();

  paintGrain(ctx, w, h, rand, 620, 0.14, 0.1);
  paintEdgeWear(ctx, w, h, rand, 0.34);
}

const TEXTURE_PAINTERS: Record<PainterlyTextureId, TexturePainter> = {
  wood_floor: (ctx, w, h, rand) => {
    paintWoodPlanks(ctx, w, h, rand, {
      baseA: '#8e5a36',
      baseB: '#6a3e22',
      grain: ['#5b341b', '#9d6840', '#b87d4e', '#472814'],
      seam: '#2b160b',
      highlight: '#d69d66',
      planks: 6,
      weathered: false,
    });
  },
  wood_porch: (ctx, w, h, rand) => {
    paintWoodPlanks(ctx, w, h, rand, {
      baseA: '#7a5f49',
      baseB: '#584434',
      grain: ['#4a3a2d', '#8b715a', '#645447', '#9b836d'],
      seam: '#241c16',
      highlight: '#bda78e',
      planks: 7,
      weathered: true,
    });
  },
  wood_pier: (ctx, w, h, rand) => {
    paintWoodPlanks(ctx, w, h, rand, {
      baseA: '#645e58',
      baseB: '#444240',
      grain: ['#393836', '#726c64', '#505658', '#867e72'],
      seam: '#1a1c1e',
      highlight: '#a8a69e',
      planks: 8,
      weathered: true,
    });
  },
  stage_wood: (ctx, w, h, rand) => {
    paintWoodPlanks(ctx, w, h, rand, {
      baseA: '#5c3a28',
      baseB: '#382218',
      grain: ['#2c1910', '#704832', '#82563c', '#4b2d1d'],
      seam: '#140c08',
      highlight: '#b57b56',
      planks: 6,
      weathered: true,
    });
  },
  autumn_brick: (ctx, w, h, rand) => {
    paintBrickWall(ctx, w, h, rand, {
      mortar: '#b6a48e',
      bricks: ['#9b4832', '#ae5538', '#823b2a', '#b66542', '#733529'],
      soot: '#38211b',
      highlight: '#e3966b',
      rows: 8,
      cols: 4,
    });
  },
  club_brick: (ctx, w, h, rand) => {
    paintBrickWall(ctx, w, h, rand, {
      mortar: '#2c222a',
      bricks: ['#4a2a36', '#3c2430', '#5a3240', '#33202a', '#663844'],
      soot: '#160e16',
      highlight: '#b45a7c',
      rows: 8,
      cols: 4,
    });
  },
  plaster_warm: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#e4cda9',
      '#c9a87e',
      ['#f2dfc0', '#b88f64', '#d8b78c', '#c8a98e'],
      18,
    );
    paintBrushStrokes(ctx, w, h, rand, {
      count: 130,
      colors: ['#f5e7cf', '#b9936a', '#d7b892'],
      minLen: 14,
      maxLen: 52,
      minWidth: 3,
      maxWidth: 11,
      angle: 0.4,
      angleJitter: Math.PI,
      alphaMin: 0.06,
      alphaMax: 0.16,
    });
    // Subtle plaster hairline cracks
    ctx.save();
    ctx.strokeStyle = 'rgba(72, 52, 38, 0.25)';
    ctx.lineWidth = 1;
    for (let c = 0; c < 4; c += 1) {
      let x = rand() * w;
      let y = rand() * h;
      ctx.beginPath();
      ctx.moveTo(x, y);
      for (let s = 0; s < 6; s += 1) {
        x += (rand() - 0.5) * 28;
        y += 8 + rand() * 18;
        ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    ctx.restore();
    paintGrain(ctx, w, h, rand, 600, 0.08, 0.08);
  },
  wallpaper_stripes: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#9da68e',
      '#7f8872',
      ['#b6bea4', '#6d755f', '#c2b08e'],
      14,
    );
    const stripes = 8;
    const sw = w / stripes;
    for (let i = 0; i < stripes; i += 1) {
      ctx.save();
      ctx.fillStyle = i % 2 === 0 ? '#b7bfa4' : '#737c66';
      ctx.globalAlpha = 0.42;
      ctx.fillRect(i * sw, 0, sw * 0.58, h);
      ctx.strokeStyle = '#d9cfb2';
      ctx.globalAlpha = 0.24;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(i * sw + sw * 0.62, 0);
      ctx.lineTo(i * sw + sw * 0.62, h);
      ctx.stroke();
      ctx.restore();
    }
    paintBrushStrokes(ctx, w, h, rand, {
      count: 75,
      colors: ['#d4c7a8', '#5c6452'],
      minLen: 18,
      maxLen: 60,
      minWidth: 2,
      maxWidth: 7,
      angle: Math.PI / 2,
      angleJitter: 0.2,
      alphaMin: 0.06,
      alphaMax: 0.14,
    });
    paintEdgeWear(ctx, w, h, rand, 0.22);
  },
  vinyl_groove: (ctx, w, h, rand) => {
    const cx = w * 0.5;
    const cy = h * 0.5;
    paintWatercolorWash(ctx, w, h, rand, '#1d1c22', '#0e0e12', ['#32303c', '#121218'], 8);
    // Anisotropic highlight wedges
    ctx.save();
    ctx.translate(cx, cy);
    for (let k = 0; k < 2; k += 1) {
      ctx.rotate(Math.PI);
      const wedge = ctx.createLinearGradient(-w * 0.4, -h * 0.4, w * 0.4, h * 0.4);
      wedge.addColorStop(0, 'rgba(255,255,255,0)');
      wedge.addColorStop(0.5, 'rgba(220, 210, 240, 0.18)');
      wedge.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = wedge;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, w * 0.49, -0.32, 0.32);
      ctx.closePath();
      ctx.fill();
    }
    // Concentric micro-grooves
    for (let r = w * 0.16; r < w * 0.48; r += 2.2) {
      ctx.strokeStyle = rand() > 0.5 ? '#2f2d38' : '#09090d';
      ctx.globalAlpha = 0.45 + rand() * 0.35;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.stroke();
    }
    // Center indie label
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#c84b38';
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.14, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#f2e2c4';
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.08, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#121014';
    ctx.beginPath();
    ctx.arc(0, 0, w * 0.024, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    paintGrain(ctx, w, h, rand, 350, 0.08, 0.06);
  },
  car_red_lacquer: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#ad2429',
      '#6d1218',
      ['#db443a', '#4d0e14', '#e87654'],
      14,
    );
    paintBrushStrokes(ctx, w, h, rand, {
      count: 95,
      colors: ['#f07a60', '#8d1a20', '#5a1014'],
      minLen: 22,
      maxLen: 80,
      minWidth: 2,
      maxWidth: 9,
      angle: 0.15,
      angleJitter: 0.25,
      alphaMin: 0.08,
      alphaMax: 0.2,
    });
    paintEdgeWear(ctx, w, h, rand, 0.26);
    paintGrain(ctx, w, h, rand, 300, 0.06, 0.08);
  },
  asphalt_wet: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#282c38',
      '#1a1d26',
      ['#3e465c', '#1c2434', '#4e3c52'],
      18,
    );
    // Oil sheen & puddle reflections
    paintBrushStrokes(ctx, w, h, rand, {
      count: 70,
      colors: ['#5c7696', '#7a6890', '#2b3242', '#9ab0c8'],
      minLen: 16,
      maxLen: 64,
      minWidth: 2.5,
      maxWidth: 8,
      angle: 0.05,
      angleJitter: 0.35,
      alphaMin: 0.06,
      alphaMax: 0.17,
    });
    paintGrain(ctx, w, h, rand, 1200, 0.22, 0.14);
  },
  autumn_grass: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#846234',
      '#584826',
      ['#a87136', '#69723a', '#ba5830', '#484020'],
      18,
    );
    paintBrushStrokes(ctx, w, h, rand, {
      count: 260,
      colors: ['#c47d3b', '#878b46', '#a84f2b', '#4d572a', '#d8a054'],
      minLen: 8,
      maxLen: 24,
      minWidth: 1.2,
      maxWidth: 3.2,
      angle: -Math.PI * 0.45,
      angleJitter: 0.55,
      alphaMin: 0.2,
      alphaMax: 0.46,
    });
    paintGrain(ctx, w, h, rand, 500, 0.12, 0.09);
  },
  denim_fabric: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#3a4f74',
      '#273652',
      ['#526c96', '#1e2a42', '#647ca4'],
      12,
    );
    // Diagonal twill weave
    ctx.save();
    for (let i = -h; i < w + h; i += 4) {
      ctx.strokeStyle = i % 8 === 0 ? '#7892ba' : '#1b263b';
      ctx.globalAlpha = 0.2;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i - h * 0.85, h);
      ctx.stroke();
    }
    ctx.restore();
    paintGrain(ctx, w, h, rand, 700, 0.12, 0.1);
  },
  leather_jacket: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#282022',
      '#181214',
      ['#423034', '#100c0e', '#523430'],
      14,
    );
    paintBrushStrokes(ctx, w, h, rand, {
      count: 90,
      colors: ['#564446', '#141012', '#6e4e44'],
      minLen: 10,
      maxLen: 36,
      minWidth: 1,
      maxWidth: 2.8,
      angle: 0.4,
      angleJitter: Math.PI,
      alphaMin: 0.1,
      alphaMax: 0.24,
    });
    paintGrain(ctx, w, h, rand, 900, 0.18, 0.08);
  },
  amp_grill: (ctx, w, h, rand) => {
    ctx.fillStyle = '#7c705e';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    const step = 6;
    for (let y = 0; y < h; y += step) {
      for (let x = 0; x < w; x += step) {
        const odd = ((x + y) / step) % 2 === 0;
        ctx.fillStyle = odd ? '#b4a58c' : '#4a4238';
        ctx.globalAlpha = 0.72 + rand() * 0.22;
        ctx.fillRect(x, y, step - 1, step - 1);
      }
    }
    ctx.restore();
    paintEdgeWear(ctx, w, h, rand, 0.34);
  },
  amp_tolex: (ctx, w, h, rand) => {
    ctx.fillStyle = '#1f1e22';
    ctx.fillRect(0, 0, w, h);
    ctx.save();
    for (let i = 0; i < 1600; i += 1) {
      const x = rand() * w;
      const y = rand() * h;
      const r = 1.1 + rand() * 2.1;
      ctx.fillStyle = rand() > 0.45 ? '#2e2d34' : '#121215';
      ctx.globalAlpha = 0.55;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
    paintEdgeWear(ctx, w, h, rand, 0.26);
  },
  ocean_surface: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#1e3c5a',
      '#12263c',
      ['#2c587a', '#162d48', '#427696', '#2a3856'],
      18,
    );
    paintBrushStrokes(ctx, w, h, rand, {
      count: 150,
      colors: ['#568eb0', '#8ab8cf', '#1b3552', '#d7e8ee'],
      minLen: 16,
      maxLen: 58,
      minWidth: 1.5,
      maxWidth: 5,
      angle: 0.04,
      angleJitter: 0.22,
      alphaMin: 0.08,
      alphaMax: 0.26,
    });
    paintGrain(ctx, w, h, rand, 450, 0.08, 0.1);
  },
  lighthouse_stripe: (ctx, w, h, rand) => {
    const bands = 4;
    const bh = h / bands;
    for (let i = 0; i < bands; i += 1) {
      const isRed = i % 2 === 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, i * bh, w, bh);
      ctx.clip();
      ctx.translate(0, i * bh);
      paintWatercolorWash(
        ctx,
        w,
        bh,
        rand,
        isRed ? '#b64034' : '#e4dac4',
        isRed ? '#963028' : '#cec0a4',
        isRed ? ['#d45848', '#7c241c'] : ['#f2ead6', '#b8ab92'],
        6,
      );
      ctx.restore();
    }
    // Paint weathered horizontal strokes over bands
    for (let i = 0; i < bands; i += 1) {
      const isRed = i % 2 === 0;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, i * bh, w, bh);
      ctx.clip();
      paintBrushStrokes(ctx, w, h, rand, {
        count: 55,
        colors: isRed ? ['#d65c4a', '#7e261e', '#cfc4ac'] : ['#f4ecda', '#b8aa92', '#8e8474'],
        minLen: 18,
        maxLen: 64,
        minWidth: 2,
        maxWidth: 7,
        angle: 0,
        angleJitter: 0.12,
        alphaMin: 0.14,
        alphaMax: 0.34,
      });
      ctx.restore();
    }
    paintGrain(ctx, w, h, rand, 650, 0.12, 0.1);
    paintEdgeWear(ctx, w, h, rand, 0.2);
  },
  notebook_paper: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#f2ead4',
      '#e4d8ba',
      ['#f9f3e3', '#d4c19a', '#cbb082'],
      10,
    );
    ctx.save();
    // Ruled cyan lines
    ctx.strokeStyle = 'rgba(72, 128, 164, 0.35)';
    ctx.lineWidth = 1.2;
    for (let y = 24; y < h; y += 16) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    // Vertical red margin line
    ctx.strokeStyle = 'rgba(186, 68, 68, 0.45)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(w * 0.16, 0);
    ctx.lineTo(w * 0.16, h);
    ctx.stroke();
    // Subtle coffee cup ring
    ctx.strokeStyle = 'rgba(132, 86, 48, 0.24)';
    ctx.lineWidth = 3.2;
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.76, 26, 0.2, Math.PI * 1.85);
    ctx.stroke();
    ctx.restore();
    paintGrain(ctx, w, h, rand, 500, 0.06, 0.05);
  },
  darkroom_tile: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#5e181d',
      '#3a0d11',
      ['#8a262c', '#26080b', '#a8363a'],
      10,
    );
    const cols = 4;
    const rows = 4;
    const tw = w / cols;
    const th = h / rows;
    ctx.save();
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const x = c * tw;
        const y = r * th;
        ctx.fillStyle = rand() > 0.5 ? '#6d1f24' : '#53151a';
        ctx.globalAlpha = 0.55;
        ctx.fillRect(x + 2, y + 2, tw - 4, th - 4);
        ctx.strokeStyle = '#d45a5a';
        ctx.globalAlpha = 0.22;
        ctx.lineWidth = 1.2;
        ctx.strokeRect(x + 3, y + 3, tw - 6, th - 6);
        ctx.strokeStyle = '#140608';
        ctx.globalAlpha = 0.8;
        ctx.lineWidth = 2.5;
        ctx.strokeRect(x, y, tw, th);
      }
    }
    ctx.restore();
    paintGrain(ctx, w, h, rand, 450, 0.1, 0.07);
  },
  concrete_rooftop: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#74747b',
      '#575860',
      ['#8c8c94', '#46474f', '#7e7668'],
      16,
    );
    // Slab expansion joints
    ctx.save();
    ctx.strokeStyle = 'rgba(28, 28, 34, 0.55)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(w * 0.5, 0);
    ctx.lineTo(w * 0.5, h);
    ctx.moveTo(0, h * 0.5);
    ctx.lineTo(w, h * 0.5);
    ctx.stroke();
    ctx.restore();
    paintBrushStrokes(ctx, w, h, rand, {
      count: 90,
      colors: ['#96969c', '#45464e', '#6f6c62'],
      minLen: 12,
      maxLen: 44,
      minWidth: 2,
      maxWidth: 7,
      angle: 0.8,
      angleJitter: Math.PI,
      alphaMin: 0.06,
      alphaMax: 0.16,
    });
    paintGrain(ctx, w, h, rand, 1100, 0.18, 0.14);
  },
  rusty_metal: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#645c5c',
      '#463c3a',
      ['#9c4a26', '#b8622e', '#3a3c42', '#78341c'],
      20,
    );
    paintBrushStrokes(ctx, w, h, rand, {
      count: 110,
      colors: ['#b55529', '#7d341a', '#8c949c', '#d47c42'],
      minLen: 10,
      maxLen: 40,
      minWidth: 1.5,
      maxWidth: 6,
      angle: 0.2,
      angleJitter: 1.2,
      alphaMin: 0.14,
      alphaMax: 0.34,
    });
    // Rivets along top/bottom seam
    ctx.save();
    for (let x = 16; x < w; x += 32) {
      for (const y of [14, h - 14]) {
        ctx.fillStyle = '#2d2422';
        ctx.beginPath();
        ctx.arc(x + 1, y + 1, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#8d827e';
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
    paintGrain(ctx, w, h, rand, 750, 0.14, 0.1);
  },
  velvet_curtain: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#72182b',
      '#420b17',
      ['#96223c', '#2a060f', '#b2344f'],
      12,
    );
    // Vertical drapery folds
    const folds = 9;
    const fw = w / folds;
    for (let i = 0; i < folds; i += 1) {
      const x = i * fw;
      const g = ctx.createLinearGradient(x, 0, x + fw, 0);
      g.addColorStop(0, 'rgba(18, 4, 8, 0.65)');
      g.addColorStop(0.45, 'rgba(196, 56, 86, 0.32)');
      g.addColorStop(0.7, 'rgba(128, 22, 46, 0.15)');
      g.addColorStop(1, 'rgba(18, 4, 8, 0.65)');
      ctx.fillStyle = g;
      ctx.fillRect(x, 0, fw, h);
    }
    paintBrushStrokes(ctx, w, h, rand, {
      count: 85,
      colors: ['#c64b68', '#300912'],
      minLen: 24,
      maxLen: 72,
      minWidth: 1.5,
      maxWidth: 4,
      angle: Math.PI / 2,
      angleJitter: 0.08,
      alphaMin: 0.08,
      alphaMax: 0.2,
    });
    paintGrain(ctx, w, h, rand, 450, 0.1, 0.08);
  },
  radio_panel: (ctx, w, h, rand) => {
    paintWatercolorWash(
      ctx,
      w,
      h,
      rand,
      '#3e3934',
      '#272420',
      ['#564e44', '#1a1816', '#6c5c46'],
      10,
    );
    // Brushed metal horizontal striations
    paintBrushStrokes(ctx, w, h, rand, {
      count: 140,
      colors: ['#7c7264', '#221f1c', '#a69478'],
      minLen: 24,
      maxLen: 96,
      minWidth: 0.8,
      maxWidth: 1.8,
      angle: 0,
      angleJitter: 0.04,
      alphaMin: 0.08,
      alphaMax: 0.22,
    });
    // Warm amber tuning scale ticks
    ctx.save();
    ctx.strokeStyle = 'rgba(244, 178, 92, 0.62)';
    ctx.lineWidth = 1.6;
    ctx.strokeRect(w * 0.1, h * 0.22, w * 0.8, h * 0.24);
    for (let x = w * 0.14; x <= w * 0.86; x += w * 0.045) {
      ctx.beginPath();
      ctx.moveTo(x, h * 0.28);
      ctx.lineTo(x, h * 0.4);
      ctx.stroke();
    }
    ctx.restore();
    paintEdgeWear(ctx, w, h, rand, 0.28);
  },
  poster_static: (ctx, w, h, rand) => {
    paintPosterArt(
      ctx,
      w,
      h,
      rand,
      '91.7 FM STATIC',
      'LIVE AT THE ROOKERY',
      '#221c2a',
      '#e25b3d',
      'waveform',
    );
  },
  poster_feedback: (ctx, w, h, rand) => {
    paintPosterArt(
      ctx,
      w,
      h,
      rand,
      'VELVET FEEDBACK',
      'DOORS 9PM // NO COVER',
      '#2d141c',
      '#d83a52',
      'lightning',
    );
  },
  poster_bside: (ctx, w, h, rand) => {
    paintPosterArt(
      ctx,
      w,
      h,
      rand,
      'B-SIDE NOWHERE',
      'SIDE B // OCTOBER TAPES',
      '#1a2836',
      '#e0a448',
      'vinyl',
    );
  },
};

export function getTexture(
  id: PainterlyTextureId,
  repeatX = 1,
  repeatY = 1,
): THREE.Texture {
  let base = baseTextureCache.get(id);
  if (!base) {
    const size = 256;
    const created = tryCreateCanvas(size, size);
    if (!created) {
      base = createFallbackTexture(FALLBACK_COLORS[id]);
    } else {
      const rand = mulberry32(hashString(`tex:${id}`));
      TEXTURE_PAINTERS[id](created.ctx, size, size, rand);
      base = finalizeCanvasTexture(created.canvas, true);
    }
    baseTextureCache.set(id, base);
    trackedTextures.add(base);
  }

  base.userData.painterlyTextureId = id;
  base.userData.repeatX = 1;
  base.userData.repeatY = 1;

  if (repeatX === 1 && repeatY === 1) {
    base.wrapS = THREE.RepeatWrapping;
    base.wrapT = THREE.RepeatWrapping;
    base.repeat.set(1, 1);
    return base;
  }

  const key = `${id}:${repeatX}:${repeatY}`;
  const existing = repeatedTextureCache.get(key);
  if (existing) {
    return existing;
  }

  const cloned = base.clone();
  cloned.wrapS = THREE.RepeatWrapping;
  cloned.wrapT = THREE.RepeatWrapping;
  cloned.repeat.set(repeatX, repeatY);
  cloned.userData.painterlyTextureId = id;
  cloned.userData.repeatX = repeatX;
  cloned.userData.repeatY = repeatY;
  cloned.needsUpdate = true;
  repeatedTextureCache.set(key, cloned);
  trackedTextures.add(cloned);
  return cloned;
}

export function getPbrBundle(
  id: PainterlyTextureId,
  repeatX = 1,
  repeatY = 1,
): PbrTextureBundle {
  const placeholder = getTexture(id, repeatX, repeatY);
  const bundle: PbrTextureBundle = { map: placeholder };

  if (!PBR_TEXTURE_IDS.has(id) || !isBrowserImageEnvironment()) {
    return bundle;
  }

  const gen = disposeGeneration;
  void loadPbrBase(id).then((base) => {
    if (!base || gen !== disposeGeneration) {
      return;
    }
    if (base.map) {
      bundle.map = getRepeatedPbrVariant(id, 'diff', base.map, repeatX, repeatY);
    }
    if (base.normalMap) {
      bundle.normalMap = getRepeatedPbrVariant(id, 'nor', base.normalMap, repeatX, repeatY);
    }
    if (base.roughnessMap) {
      bundle.roughnessMap = getRepeatedPbrVariant(id, 'rough', base.roughnessMap, repeatX, repeatY);
    }
  });

  return bundle;
}

export function attachRealPbrToMaterial(
  mat: THREE.MeshStandardMaterial,
  id: PainterlyTextureId,
  repeatX = 1,
  repeatY = 1,
): void {
  if (!PBR_TEXTURE_IDS.has(id) || !isBrowserImageEnvironment()) {
    return;
  }

  let matDisposed = false;
  const gen = disposeGeneration;
  mat.addEventListener('dispose', () => {
    matDisposed = true;
  });

  void loadPbrBase(id).then((base) => {
    if (!base || matDisposed || gen !== disposeGeneration) {
      return;
    }
    let updated = false;
    if (base.map) {
      mat.map = getRepeatedPbrVariant(id, 'diff', base.map, repeatX, repeatY);
      updated = true;
    }
    if (base.normalMap) {
      mat.normalMap = getRepeatedPbrVariant(id, 'nor', base.normalMap, repeatX, repeatY);
      mat.normalScale.set(0.85, 0.85);
      updated = true;
    }
    if (base.roughnessMap) {
      mat.roughnessMap = getRepeatedPbrVariant(id, 'rough', base.roughnessMap, repeatX, repeatY);
      updated = true;
    }
    if (updated) {
      mat.needsUpdate = true;
    }
  });
}

interface FacePalette {
  skin: string;
  skinShadow: string;
  blush: string;
  iris: string;
  brow: string;
  liner: string;
  linerHeavy: boolean;
  lip: string;
  freckles: boolean;
  stubble: boolean;
  ghostlyTint?: string;
}

const FACE_PALETTES: Record<CharacterId, FacePalette> = {
  peyton: {
    skin: '#ebd0bc',
    skinShadow: '#c89e88',
    blush: 'rgba(196, 108, 102, 0.28)',
    iris: '#4b6878',
    brow: '#251a1d',
    liner: '#171216',
    linerHeavy: true,
    lip: '#a85a5e',
    freckles: true,
    stubble: false,
  },
  jude: {
    skin: '#cf9e7e',
    skinShadow: '#a47052',
    blush: 'rgba(176, 94, 72, 0.2)',
    iris: '#523b2a',
    brow: '#2c1e16',
    liner: '#241812',
    linerHeavy: false,
    lip: '#9a5d4f',
    freckles: false,
    stubble: true,
  },
  sloane: {
    skin: '#e2c2b2',
    skinShadow: '#bc907e',
    blush: 'rgba(180, 92, 108, 0.25)',
    iris: '#3b6456',
    brow: '#26181c',
    liner: '#181018',
    linerHeavy: true,
    lip: '#7f334a',
    freckles: false,
    stubble: false,
  },
  cole: {
    skin: '#e0b89c',
    skinShadow: '#b8886a',
    blush: 'rgba(186, 106, 86, 0.24)',
    iris: '#586e4c',
    brow: '#4c3222',
    liner: '#302218',
    linerHeavy: false,
    lip: '#a46458',
    freckles: true,
    stubble: true,
  },
  mara: {
    skin: '#aa7456',
    skinShadow: '#7e4e38',
    blush: 'rgba(164, 74, 62, 0.22)',
    iris: '#34241e',
    brow: '#1e1412',
    liner: '#181010',
    linerHeavy: false,
    lip: '#7c3f3d',
    freckles: false,
    stubble: false,
  },
  julian: {
    skin: '#d8b49e',
    skinShadow: '#ad846c',
    blush: 'rgba(160, 92, 82, 0.16)',
    iris: '#5a6672',
    brow: '#443e3c',
    liner: '#282222',
    linerHeavy: false,
    lip: '#92625a',
    freckles: false,
    stubble: true,
  },
  elena: {
    skin: '#e5cfc6',
    skinShadow: '#b49ba0',
    blush: 'rgba(166, 114, 128, 0.22)',
    iris: '#526e84',
    brow: '#2c2228',
    liner: '#1c1820',
    linerHeavy: false,
    lip: '#9c626e',
    freckles: false,
    stubble: false,
    ghostlyTint: 'rgba(170, 214, 232, 0.14)',
  },
};

export function createFaceTexture(characterId: CharacterId): THREE.Texture {
  const cached = faceTextureCache.get(characterId);
  if (cached) {
    return cached;
  }

  const size = 256;
  const created = tryCreateCanvas(size, size);
  if (!created) {
    const fallback = createFallbackTexture(CHARACTER_FALLBACK_COLORS[characterId]);
    faceTextureCache.set(characterId, fallback);
    trackedTextures.add(fallback);
    return fallback;
  }

  const { canvas, ctx } = created;
  const rand = mulberry32(hashString(`face:${characterId}`));
  const pal = FACE_PALETTES[characterId];

  // Warm painterly skin wash
  paintWatercolorWash(
    ctx,
    size,
    size,
    rand,
    pal.skin,
    pal.skinShadow,
    [pal.skin, pal.skinShadow, pal.blush],
    10,
  );

  if (pal.ghostlyTint) {
    ctx.fillStyle = pal.ghostlyTint;
    ctx.fillRect(0, 0, size, size);
  }

  // Cheek warmth
  for (const cx of [size * 0.27, size * 0.73]) {
    const g = ctx.createRadialGradient(cx, size * 0.56, 4, cx, size * 0.56, 36);
    g.addColorStop(0, pal.blush);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, size * 0.56, 36, 0, Math.PI * 2);
    ctx.fill();
  }

  // Subtle jaw & temple painterly shading
  paintBrushStrokes(ctx, size, size, rand, {
    count: 42,
    colors: [pal.skinShadow, pal.skin],
    minLen: 14,
    maxLen: 40,
    minWidth: 4,
    maxWidth: 10,
    angle: Math.PI * 0.5,
    angleJitter: 0.6,
    alphaMin: 0.06,
    alphaMax: 0.14,
  });

  // Eyes (left & right)
  const eyeY = size * 0.42;
  const eyeOffsets = [size * 0.34, size * 0.66];
  for (let i = 0; i < eyeOffsets.length; i += 1) {
    const ex = eyeOffsets[i];
    const dir = i === 0 ? -1 : 1;

    // Smudged under-eye / eyeliner shadow
    if (pal.linerHeavy) {
      const smudge = ctx.createRadialGradient(ex, eyeY + 2, 4, ex, eyeY + 2, 26);
      smudge.addColorStop(0, 'rgba(26, 18, 24, 0.52)');
      smudge.addColorStop(1, 'rgba(26, 18, 24, 0)');
      ctx.fillStyle = smudge;
      ctx.beginPath();
      ctx.ellipse(ex, eyeY + 2, 26, 15, dir * -0.1, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sclera
    ctx.fillStyle = '#f4eee6';
    ctx.beginPath();
    ctx.ellipse(ex, eyeY, 17, 10, dir * -0.06, 0, Math.PI * 2);
    ctx.fill();

    // Iris + pupil + hand-painted catchlight
    ctx.fillStyle = pal.iris;
    ctx.beginPath();
    ctx.arc(ex, eyeY, 8.2, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#141016';
    ctx.beginPath();
    ctx.arc(ex, eyeY, 4.1, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#fff9f0';
    ctx.beginPath();
    ctx.arc(ex - 2.6, eyeY - 2.6, 2.2, 0, Math.PI * 2);
    ctx.fill();

    // Upper lash & winged eyeliner stroke
    ctx.strokeStyle = pal.liner;
    ctx.lineWidth = pal.linerHeavy ? 3.8 : 2.3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(ex - 18, eyeY + 1);
    ctx.quadraticCurveTo(ex, eyeY - 12, ex + 18 + dir * 4, eyeY - (pal.linerHeavy ? 3 : 0));
    ctx.stroke();

    // Lower smudged liner
    if (pal.linerHeavy) {
      ctx.globalAlpha = 0.55;
      ctx.lineWidth = 2.1;
      ctx.beginPath();
      ctx.moveTo(ex - 14, eyeY + 8);
      ctx.quadraticCurveTo(ex, eyeY + 12, ex + 14, eyeY + 8);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }

    // Expressive painted eyebrow
    ctx.strokeStyle = pal.brow;
    ctx.lineWidth = 4.2;
    ctx.beginPath();
    ctx.moveTo(ex - 20, eyeY - 18);
    ctx.quadraticCurveTo(ex + dir * 3, eyeY - 25, ex + 20, eyeY - 16);
    ctx.stroke();
  }

  // Nose bridge shadow & tip highlight
  ctx.save();
  ctx.strokeStyle = pal.skinShadow;
  ctx.lineWidth = 4;
  ctx.lineCap = 'round';
  ctx.globalAlpha = 0.52;
  ctx.beginPath();
  ctx.moveTo(size * 0.5 - 3, size * 0.44);
  ctx.quadraticCurveTo(size * 0.5 - 6, size * 0.56, size * 0.5, size * 0.61);
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 245, 232, 0.35)';
  ctx.beginPath();
  ctx.ellipse(size * 0.5, size * 0.59, 6, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Freckles
  if (pal.freckles) {
    ctx.save();
    ctx.fillStyle = pal.skinShadow;
    for (let f = 0; f < 22; f += 1) {
      const fx = size * (0.24 + rand() * 0.52);
      const fy = size * (0.51 + rand() * 0.11);
      ctx.globalAlpha = 0.32 + rand() * 0.25;
      ctx.beginPath();
      ctx.arc(fx, fy, 1 + rand() * 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Stubble texture
  if (pal.stubble) {
    ctx.save();
    ctx.fillStyle = '#2a201c';
    for (let s = 0; s < 160; s += 1) {
      const sx = size * (0.28 + rand() * 0.44);
      const sy = size * (0.68 + rand() * 0.22);
      ctx.globalAlpha = 0.08 + rand() * 0.12;
      ctx.fillRect(sx, sy, 1.3, 1.8);
    }
    ctx.restore();
  }

  // Mouth / lips
  const mouthY = size * 0.74;
  ctx.save();
  ctx.fillStyle = pal.lip;
  ctx.beginPath();
  ctx.moveTo(size * 0.4, mouthY);
  ctx.quadraticCurveTo(size * 0.46, mouthY - 5, size * 0.5, mouthY - 2);
  ctx.quadraticCurveTo(size * 0.54, mouthY - 5, size * 0.6, mouthY);
  ctx.quadraticCurveTo(size * 0.5, mouthY + 9, size * 0.4, mouthY);
  ctx.fill();

  ctx.strokeStyle = 'rgba(42, 20, 24, 0.55)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(size * 0.39, mouthY);
  ctx.quadraticCurveTo(size * 0.5, mouthY + 2.5, size * 0.61, mouthY);
  ctx.stroke();
  ctx.restore();

  paintGrain(ctx, size, size, rand, 280, 0.05, 0.05);

  const texture = finalizeCanvasTexture(canvas, false);
  faceTextureCache.set(characterId, texture);
  trackedTextures.add(texture);
  return texture;
}

export function createCharcoalWallTexture(): THREE.Texture {
  const size = 512;
  const created = tryCreateCanvas(size, size);
  if (!created) {
    const fallback = createFallbackTexture([196, 184, 166]);
    trackedTextures.add(fallback);
    return fallback;
  }

  const { canvas, ctx } = created;
  const rand = mulberry32(hashString('charcoal_wall_peyton'));

  // Warm weathered plaster background
  paintWatercolorWash(
    ctx,
    size,
    size,
    rand,
    '#d9cbb2',
    '#b8a487',
    ['#e8dcc4', '#9e8b70', '#cbb898'],
    18,
  );
  paintGrain(ctx, size, size, rand, 1200, 0.09, 0.08);

  const cx = size * 0.5;
  const cy = size * 0.5;

  // Expressive charcoal wing silhouettes sweeping left & right
  ctx.save();
  ctx.lineCap = 'round';
  for (const side of [-1, 1]) {
    for (let feather = 0; feather < 14; feather += 1) {
      const t = feather / 13;
      const startX = cx + side * 26;
      const startY = cy - 12 + t * 44;
      const endX = cx + side * (120 + (1 - t * 0.55) * 108);
      const endY = cy - 115 + t * 185;
      ctx.strokeStyle = feather % 2 === 0 ? '#1b181b' : '#352f34';
      ctx.globalAlpha = 0.52 + rand() * 0.35;
      ctx.lineWidth = 6 + (1 - t) * 7;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.quadraticCurveTo(
        cx + side * (95 + t * 35),
        cy - 85 + t * 90,
        endX,
        endY,
      );
      ctx.stroke();
    }
  }
  ctx.restore();

  // Central cracked vinyl heart motif
  ctx.save();
  ctx.translate(cx, cy);
  ctx.fillStyle = '#18161a';
  ctx.globalAlpha = 0.88;
  ctx.beginPath();
  ctx.moveTo(0, 56);
  ctx.bezierCurveTo(-84, 10, -84, -68, -36, -68);
  ctx.bezierCurveTo(-12, -68, 0, -48, 0, -34);
  ctx.bezierCurveTo(0, -48, 12, -68, 36, -68);
  ctx.bezierCurveTo(84, -68, 84, 10, 0, 56);
  ctx.closePath();
  ctx.fill();

  // Concentric etched vinyl grooves inside the heart
  ctx.clip();
  ctx.strokeStyle = 'rgba(232, 220, 198, 0.24)';
  ctx.lineWidth = 1.5;
  for (let r = 18; r <= 90; r += 8) {
    ctx.beginPath();
    ctx.arc(0, -10, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Jagged lightning crack & crimson center label bleed
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = '#dfd2b8';
  ctx.lineWidth = 3.2;
  ctx.beginPath();
  ctx.moveTo(-4, -36);
  ctx.lineTo(8, -14);
  ctx.lineTo(-9, 8);
  ctx.lineTo(6, 32);
  ctx.lineTo(-2, 56);
  ctx.stroke();

  ctx.fillStyle = 'rgba(156, 44, 48, 0.72)';
  ctx.beginPath();
  ctx.arc(0, -10, 11, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Charcoal smudges & vertical drips
  paintBrushStrokes(ctx, size, size, rand, {
    count: 60,
    colors: ['#1e1a1e', '#40383e'],
    minLen: 16,
    maxLen: 70,
    minWidth: 1.5,
    maxWidth: 4.5,
    angle: Math.PI * 0.5,
    angleJitter: 0.45,
    alphaMin: 0.14,
    alphaMax: 0.34,
  });

  // Raw hand-scrawled "PEOPLE ALWAYS LEAVE" motif
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#181417';
  ctx.globalAlpha = 0.88;
  ctx.translate(cx, size * 0.82);
  ctx.rotate(-0.04);
  ctx.font = 'bold 34px "Courier New", monospace';
  ctx.fillText('PEOPLE ALWAYS LEAVE', 0, 0, size * 0.84);
  ctx.strokeStyle = '#1c171a';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-size * 0.34, 10);
  ctx.quadraticCurveTo(0, 18, size * 0.34, 8);
  ctx.stroke();
  ctx.restore();

  paintEdgeWear(ctx, size, size, rand, 0.25);

  const texture = finalizeCanvasTexture(canvas, false);
  trackedTextures.add(texture);
  return loadArtImageTexture('./art/mural_people_always_leave.jpg', texture);
}

export function createPosterTexture(
  title: string,
  subtitle: string,
  bg: string,
  accent: string,
): THREE.Texture {
  const w = 256;
  const h = 384;
  const created = tryCreateCanvas(w, h);
  if (!created) {
    const fallback = createFallbackTexture([42, 32, 46]);
    trackedTextures.add(fallback);
    return fallback;
  }

  const rand = mulberry32(hashString(`poster:${title}:${subtitle}:${bg}:${accent}`));
  paintPosterArt(created.ctx, w, h, rand, title, subtitle, bg, accent, 'vinyl');
  const texture = finalizeCanvasTexture(created.canvas, false);
  trackedTextures.add(texture);

  const upperTitle = title.toUpperCase();
  const upperCombined = `${upperTitle} ${subtitle.toUpperCase()}`;
  if (upperTitle.includes('STATIC')) {
    return loadArtImageTexture('./art/poster_static_room.jpg', texture);
  }
  if (
    upperCombined.includes('B-SIDE') ||
    upperCombined.includes('SIDE B') ||
    upperCombined.includes('PINEHAVEN')
  ) {
    return loadArtImageTexture('./art/poster_bside_vinyl.jpg', texture);
  }

  return texture;
}

export function disposeAllTextures(): void {
  disposeGeneration += 1;
  for (const texture of trackedTextures) {
    texture.dispose();
  }
  trackedTextures.clear();
  baseTextureCache.clear();
  repeatedTextureCache.clear();
  faceTextureCache.clear();
  pbrBaseCache.clear();
  pbrRepeatedCache.clear();
  pbrLoadPromises.clear();
  artImageLoadPromises.clear();
}
