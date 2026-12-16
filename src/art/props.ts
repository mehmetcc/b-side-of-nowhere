import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { cloneGlbNormalized, loadRawGlb } from './modelLoader';

const propGlbCache = new Map<string, Promise<THREE.Group | null>>();
let propGltfLoader: GLTFLoader | null = null;

function getPropGltfLoader(): GLTFLoader {
  if (!propGltfLoader) {
    const dracoLoader = new DRACOLoader();
    dracoLoader.setDecoderPath('./draco/');
    propGltfLoader = new GLTFLoader();
    propGltfLoader.setDRACOLoader(dracoLoader);
  }
  return propGltfLoader;
}

function loadRawPropGlb(url: string): Promise<THREE.Group | null> {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') {
    return Promise.resolve(null);
  }
  const existing = propGlbCache.get(url);
  if (existing) {
    return existing;
  }
  const promise = getPropGltfLoader()
    .loadAsync(url)
    .then((gltf) => gltf.scene ?? null)
    .catch(() => null);
  propGlbCache.set(url, promise);
  return promise;
}

function cloneTreeNormalized(
  template: THREE.Group,
  targetHeight: number,
  rotationY: number,
): THREE.Group {
  const wrapper = new THREE.Group();
  const instance = template.clone(true);
  instance.traverse((node) => {
    if (node instanceof THREE.Mesh) {
      // Clone geometry per instance so scene.dispose() never corrupts propGlbCache
      node.geometry = node.geometry.clone();
    }
  });
  instance.rotation.y = rotationY;
  wrapper.add(instance);
  wrapper.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(wrapper);
  if (!bounds.isEmpty()) {
    const size = new THREE.Vector3();
    bounds.getSize(size);
    const scaleFactor = targetHeight / Math.max(size.y, 1e-5);
    wrapper.scale.multiplyScalar(scaleFactor);
    wrapper.updateMatrixWorld(true);

    bounds.setFromObject(wrapper);
    const center = new THREE.Vector3();
    bounds.getCenter(center);
    wrapper.position.x -= center.x;
    wrapper.position.z -= center.z;
    if (Number.isFinite(bounds.min.y)) {
      wrapper.position.y -= bounds.min.y;
    }
  }

  return wrapper;
}

function makeCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void
): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  draw(ctx, width, height);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function mulberry32(seed: number): () => number {
  let t = seed >>> 0;
  return () => {
    t += 0x6d2b79f5;
    let r = Math.imul(t ^ (t >>> 15), 1 | t);
    r ^= r + Math.imul(r ^ (r >>> 7), 61 | r);
    return ((r ^ (r >>> 14)) >>> 0) / 4294967296;
  };
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      const isAdditiveOrGlow =
        !Array.isArray(mat) &&
        (mat.blending === THREE.AdditiveBlending || (mat.transparent && mat.depthWrite === false));
      obj.castShadow = !isAdditiveOrGlow;
      obj.receiveShadow = !isAdditiveOrGlow;
    }
  });
}

function prepareGlbPropInstance(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    // Clone geometry & material per instance so scene.dispose() never corrupts cached templates
    node.geometry = node.geometry.clone();
    let hasTransparentMat = false;
    const enhanceMaterial = (mat: THREE.Material): THREE.Material => {
      const cloned = mat.clone();
      if (cloned.transparent) {
        hasTransparentMat = true;
      }
      if (cloned instanceof THREE.MeshStandardMaterial) {
        const isGlossOrMetal =
          cloned.metalness > 0.6 ||
          cloned.name.includes('Chrome') ||
          cloned.name.includes('Alu') ||
          cloned.name.includes('Sunburst') ||
          cloned.name.includes('Vinyl');
        cloned.envMapIntensity = Math.max(cloned.envMapIntensity ?? 1, isGlossOrMetal ? 1.25 : 1.12);
      }
      return cloned;
    };

    node.material = Array.isArray(node.material)
      ? node.material.map(enhanceMaterial)
      : enhanceMaterial(node.material);
    node.castShadow = !hasTransparentMat;
    node.receiveShadow = true;
  });
}

interface PropDisposeTracker {
  isDisposed: () => boolean;
  cleanup: () => void;
}

/**
 * Tracks whether a procedural prop group (or its fallback meshes) has been torn down
 * by a scene `dispose()` or `clear()` before an async GLB load finishes.
 */
function attachPropDisposeTracker(
  group: THREE.Group,
  fallbackGroup: THREE.Group,
): PropDisposeTracker {
  let disposed = false;
  group.userData._disposed = false;
  group.userData.markDisposed = () => {
    disposed = true;
    group.userData._disposed = true;
  };

  let sentinelGeo: THREE.BufferGeometry | null = null;
  fallbackGroup.traverse((obj) => {
    if (!sentinelGeo && obj instanceof THREE.Mesh && obj.geometry) {
      sentinelGeo = obj.geometry;
    }
  });

  const onSentinelDispose = (): void => {
    disposed = true;
    group.userData._disposed = true;
    if (sentinelGeo) {
      sentinelGeo.removeEventListener('dispose', onSentinelDispose);
    }
  };
  if (sentinelGeo) {
    (sentinelGeo as THREE.BufferGeometry).addEventListener('dispose', onSentinelDispose);
  }

  return {
    isDisposed: () =>
      disposed || group.userData._disposed === true || fallbackGroup.parent === null,
    cleanup: () => {
      if (sentinelGeo) {
        sentinelGeo.removeEventListener('dispose', onSentinelDispose);
        sentinelGeo = null;
      }
    },
  };
}

function createVinylDiscMesh(labelColor: number, accentColor: number): THREE.Group {
  const disc = new THREE.Group();
  const vinylMat = new THREE.MeshPhysicalMaterial({
    color: 0x111215,
    roughness: 0.2,
    metalness: 0.12,
    clearcoat: 0.65,
    clearcoatRoughness: 0.22,
  });
  const record = new THREE.Mesh(new THREE.CylinderGeometry(0.148, 0.148, 0.004, 32), vinylMat);
  disc.add(record);

  // Subtle concentric groove rings
  const grooveMat = new THREE.MeshStandardMaterial({
    color: 0x1d1f24,
    roughness: 0.35,
    metalness: 0.25,
  });
  for (const r of [0.085, 0.112, 0.136]) {
    const groove = new THREE.Mesh(new THREE.TorusGeometry(r, 0.0009, 6, 32), grooveMat);
    groove.rotation.x = Math.PI / 2;
    groove.position.y = 0.0022;
    disc.add(groove);
  }

  const labelMat = new THREE.MeshStandardMaterial({ color: labelColor, roughness: 0.65 });
  const label = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.0046, 24), labelMat);
  disc.add(label);

  const innerRing = new THREE.Mesh(
    new THREE.TorusGeometry(0.032, 0.002, 6, 20),
    new THREE.MeshStandardMaterial({ color: accentColor, roughness: 0.5 })
  );
  innerRing.rotation.x = Math.PI / 2;
  innerRing.position.y = 0.0026;
  disc.add(innerRing);

  return disc;
}

/**
 * Peyton's bedroom bed: iron/wood frame, rumpled burgundy quilt, pillows.
 * Headboard toward -Z, foot toward +Z, rests on y = 0.
 */
export function createBedroomBed(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BedroomBed';

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x523424, roughness: 0.72, metalness: 0.05 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x222328, roughness: 0.48, metalness: 0.72 });
  const sheetMat = new THREE.MeshStandardMaterial({ color: 0xdfd5c5, roughness: 0.88 });
  const quiltMat = new THREE.MeshStandardMaterial({ color: 0x6e1f2b, roughness: 0.86 });
  const quiltFoldMat = new THREE.MeshStandardMaterial({ color: 0x571722, roughness: 0.9 });
  const pillowMat = new THREE.MeshStandardMaterial({ color: 0xe6ddd0, roughness: 0.82 });
  const throwPillowMat = new THREE.MeshStandardMaterial({ color: 0xb87439, roughness: 0.85 });

  // Corner wooden posts (headboard taller)
  const postPositions: [number, number, number][] = [
    [-0.72, -1.04, 1.06],
    [0.72, -1.04, 1.06],
    [-0.72, 1.04, 0.64],
    [0.72, 1.04, 0.64],
  ];
  for (const [px, pz, ph] of postPositions) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.042, ph, 12), woodMat);
    post.position.set(px, ph * 0.5, pz);
    group.add(post);

    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.048, 12, 10), ironMat);
    finial.position.set(px, ph + 0.03, pz);
    group.add(finial);
  }

  // Headboard & footboard wrought-iron rails + vertical spindles
  for (const [zPos, topY, botY] of [
    [-1.04, 0.98, 0.34],
    [1.04, 0.58, 0.3],
  ] as [number, number, number][]) {
    const topRail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.44, 10), ironMat);
    topRail.rotation.z = Math.PI / 2;
    topRail.position.set(0, topY, zPos);
    group.add(topRail);

    const botRail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.44, 10), ironMat);
    botRail.rotation.z = Math.PI / 2;
    botRail.position.set(0, botY, zPos);
    group.add(botRail);

    const h = topY - botY;
    for (let i = -3; i <= 3; i++) {
      const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, h, 8), ironMat);
      spindle.position.set(i * 0.18, botY + h * 0.5, zPos);
      group.add(spindle);
    }
  }

  // Side bed rails
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.11, 2.08), woodMat);
    rail.position.set(side * 0.71, 0.28, 0);
    group.add(rail);
  }

  // Mattress
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.22, 1.98), sheetMat);
  mattress.position.set(0, 0.39, 0);
  group.add(mattress);

  // Rumpled burgundy quilt (main body + draped sides + angled top fold)
  const quiltMain = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.14, 1.46), quiltMat);
  quiltMain.position.set(0, 0.45, 0.25);
  group.add(quiltMain);

  // Sculpted rumple ridges across the quilt
  const rumpleSpecs: [number, number, number, number, number][] = [
    [-0.25, 0.53, 0.05, 0.75, 0.12],
    [0.18, 0.535, 0.32, 0.88, -0.18],
    [-0.08, 0.528, 0.64, 0.96, 0.08],
  ];
  for (const [rx, ry, rz, rw, rotY] of rumpleSpecs) {
    const fold = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.052, rw, 10), quiltFoldMat);
    fold.rotation.z = Math.PI / 2;
    fold.rotation.y = rotY;
    fold.scale.set(1, 1, 0.55);
    fold.position.set(rx, ry, rz);
    group.add(fold);
  }

  // Turned-down sheet cuff near pillows
  const cuff = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.08, 0.18), sheetMat);
  cuff.position.set(0, 0.5, -0.45);
  cuff.rotation.x = 0.12;
  group.add(cuff);

  // Pillows
  for (const [px, rotY, rotZ] of [
    [-0.34, 0.08, 0.03],
    [0.32, -0.1, -0.02],
  ] as [number, number, number][]) {
    const pillow = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.13, 0.36), pillowMat);
    pillow.position.set(px, 0.56, -0.78);
    pillow.rotation.set(0.22, rotY, rotZ);
    group.add(pillow);
  }
  const accentPillow = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.11, 0.28), throwPillowMat);
  accentPillow.position.set(0.04, 0.59, -0.62);
  accentPillow.rotation.set(0.36, 0.24, 0.05);
  group.add(accentPillow);

  enableShadows(group);
  return group;
}

/**
 * Wooden desk with open spiral sketchbook, pencils, ceramic mug, and warm glowing desk lamp.
 */
export function createDeskWithSketchbook(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DeskWithSketchbook';

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b452c, roughness: 0.72, metalness: 0.04 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x4f311e, roughness: 0.78 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a255, roughness: 0.32, metalness: 0.82 });

  // Tabletop (y = 0.74 top surface)
  const tabletop = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.05, 0.72), woodMat);
  tabletop.position.set(0, 0.715, 0);
  group.add(tabletop);

  // Apron & right drawer pedestal
  const apron = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.09, 0.62), darkWoodMat);
  apron.position.set(0, 0.645, 0);
  group.add(apron);

  const drawerBox = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.36, 0.6), darkWoodMat);
  drawerBox.position.set(0.42, 0.5, 0);
  group.add(drawerBox);

  for (const dy of [0.58, 0.42]) {
    const face = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.13, 0.025), woodMat);
    face.position.set(0.42, dy, 0.308);
    group.add(face);
    const pull = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.06, 8), brassMat);
    pull.rotation.z = Math.PI / 2;
    pull.position.set(0.42, dy, 0.33);
    group.add(pull);
  }

  // Four legs resting at y = 0
  for (const [lx, lz] of [
    [-0.6, -0.29],
    [-0.6, 0.29],
    [0.6, -0.29],
    [0.6, 0.29],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.69, 0.055), darkWoodMat);
    leg.position.set(lx, 0.345, lz);
    group.add(leg);
  }

  // Open spiral sketchbook
  const sketchbook = new THREE.Group();
  sketchbook.position.set(-0.08, 0.742, 0.06);
  sketchbook.rotation.y = 0.08;
  group.add(sketchbook);

  const coverMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.82 });
  const cover = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.012, 0.3), coverMat);
  sketchbook.add(cover);

  const sketchTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#efe7d6';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#3a3734';
    ctx.lineWidth = 3;
    // Lighthouse & coastal cliff charcoal sketch
    ctx.beginPath();
    ctx.moveTo(20, 210);
    ctx.quadraticCurveTo(95, 165, 235, 200);
    ctx.stroke();
    ctx.strokeRect(110, 72, 28, 102);
    ctx.beginPath();
    ctx.moveTo(106, 72);
    ctx.lineTo(124, 48);
    ctx.lineTo(142, 72);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(58,55,52,0.45)';
    ctx.beginPath();
    ctx.moveTo(142, 62);
    ctx.lineTo(235, 32);
    ctx.moveTo(142, 68);
    ctx.lineTo(235, 92);
    ctx.stroke();
  });
  const pageMat = sketchTex
    ? new THREE.MeshStandardMaterial({ map: sketchTex, roughness: 0.9 })
    : new THREE.MeshStandardMaterial({ color: 0xefe7d6, roughness: 0.9 });

  const leftPage = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, 0.28), new THREE.MeshStandardMaterial({ color: 0xede5d4, roughness: 0.9 }));
  leftPage.position.set(-0.105, 0.012, 0);
  leftPage.rotation.z = 0.04;
  sketchbook.add(leftPage);

  const rightPage = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.008, 0.28), pageMat);
  rightPage.position.set(0.105, 0.012, 0);
  rightPage.rotation.z = -0.04;
  sketchbook.add(rightPage);

  for (let i = -4; i <= 4; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.011, 0.0022, 6, 12), brassMat);
    ring.rotation.y = Math.PI / 2;
    ring.position.set(0, 0.015, i * 0.028);
    sketchbook.add(ring);
  }

  // Pencils beside sketchbook
  for (const [px, pz, rotY, color] of [
    [-0.36, 0.14, 0.35, 0xd8a138],
    [-0.39, 0.1, 0.52, 0x2b2d30],
  ] as [number, number, number, number][]) {
    const pencil = new THREE.Mesh(
      new THREE.CylinderGeometry(0.005, 0.005, 0.17, 6),
      new THREE.MeshStandardMaterial({ color, roughness: 0.6 })
    );
    pencil.rotation.set(Math.PI / 2, 0, rotY);
    pencil.position.set(px, 0.746, pz);
    group.add(pencil);
  }

  // Ceramic mug with coffee
  const mug = new THREE.Group();
  mug.position.set(0.26, 0.74, 0.15);
  group.add(mug);

  const mugMat = new THREE.MeshStandardMaterial({ color: 0x9b4d38, roughness: 0.42 });
  const mugBody = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.038, 0.095, 16), mugMat);
  mugBody.position.y = 0.048;
  mug.add(mugBody);

  const coffee = new THREE.Mesh(
    new THREE.CylinderGeometry(0.036, 0.036, 0.006, 14),
    new THREE.MeshStandardMaterial({ color: 0x23160f, roughness: 0.25 })
  );
  coffee.position.y = 0.088;
  mug.add(coffee);

  const mugHandle = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 14, Math.PI), mugMat);
  mugHandle.rotation.z = -Math.PI / 2;
  mugHandle.position.set(0.042, 0.05, 0);
  mug.add(mugHandle);

  // Warm desk lamp with subtle PointLight + emissive shade
  const lamp = new THREE.Group();
  lamp.position.set(-0.44, 0.74, -0.18);
  lamp.rotation.y = 0.55;
  group.add(lamp);

  const lampMat = new THREE.MeshStandardMaterial({ color: 0x3b5949, roughness: 0.42, metalness: 0.45 });
  const lampBase = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.024, 16), lampMat);
  lampBase.position.y = 0.012;
  lamp.add(lampBase);

  const lowerArm = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.24, 8), brassMat);
  lowerArm.position.set(0, 0.125, -0.02);
  lowerArm.rotation.x = -0.24;
  lamp.add(lowerArm);

  const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.22, 8), brassMat);
  upperArm.position.set(0, 0.28, 0.025);
  upperArm.rotation.x = 0.62;
  lamp.add(upperArm);

  const shadeMat = new THREE.MeshStandardMaterial({
    color: 0x3b5949,
    emissive: 0x6b451a,
    emissiveIntensity: 0.35,
    roughness: 0.35,
    side: THREE.DoubleSide,
  });
  const shade = new THREE.Mesh(new THREE.ConeGeometry(0.095, 0.12, 18, 1, true), shadeMat);
  shade.position.set(0, 0.31, 0.12);
  shade.rotation.x = 0.42;
  lamp.add(shade);

  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.026, 10, 10),
    new THREE.MeshStandardMaterial({
      color: 0xfff0c8,
      emissive: 0xffc66e,
      emissiveIntensity: 1.6,
    })
  );
  bulb.position.set(0, 0.285, 0.125);
  lamp.add(bulb);

  const lampLight = new THREE.PointLight(0xffca7a, 1.35, 3.4, 1.8);
  lampLight.name = 'lampLight';
  lampLight.position.set(0, 0.26, 0.13);
  lamp.add(lampLight);

  enableShadows(group);
  return group;
}

/**
 * Vintage turntable with wooden plinth, spinning vinyl platter sub-group named 'platter',
 * tonearm, and open smoked-acrylic dust cover.
 */
export function createTurntable(withVinyl = true): THREE.Group {
  const group = new THREE.Group();
  group.name = 'Turntable';

  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = 'TurntableFallback';
  group.add(fallbackGroup);

  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x613a24, roughness: 0.62, metalness: 0.06 });
  const brushedMat = new THREE.MeshStandardMaterial({ color: 0x26292e, roughness: 0.45, metalness: 0.65 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.18, metalness: 0.9 });

  // Isolation feet resting at y = 0
  for (const [fx, fz] of [
    [-0.19, -0.14],
    [0.19, -0.14],
    [-0.19, 0.14],
    [0.19, 0.14],
  ] as [number, number][]) {
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.022, 0.016, 12), brushedMat);
    foot.position.set(fx, 0.008, fz);
    fallbackGroup.add(foot);
  }

  // Wooden plinth
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.072, 0.36), walnutMat);
  plinth.position.y = 0.052;
  fallbackGroup.add(plinth);

  const topPlate = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.32), brushedMat);
  topPlate.position.y = 0.092;
  fallbackGroup.add(topPlate);

  // Spinning platter sub-group named 'platter' kept directly on group so callers
  // capturing getObjectByName('platter') animate both the fallback and GLB platters.
  const platter = new THREE.Group();
  platter.name = 'platter';
  platter.position.set(-0.045, 0.1, 0);
  group.add(platter);

  const fallbackPlatterVisuals = new THREE.Group();
  fallbackPlatterVisuals.name = 'TurntableFallbackPlatter';
  platter.add(fallbackPlatterVisuals);

  const aluminumPlatter = new THREE.Mesh(new THREE.CylinderGeometry(0.154, 0.156, 0.016, 32), chromeMat);
  fallbackPlatterVisuals.add(aluminumPlatter);

  const mat = new THREE.MeshStandardMaterial({ color: 0x17181b, roughness: 0.92 });
  const rubberMat = new THREE.Mesh(new THREE.CylinderGeometry(0.149, 0.149, 0.004, 28), mat);
  rubberMat.position.y = 0.01;
  fallbackPlatterVisuals.add(rubberMat);

  const spindle = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.024, 8), chromeMat);
  spindle.position.y = 0.016;
  fallbackPlatterVisuals.add(spindle);

  if (withVinyl) {
    const vinyl = createVinylDiscMesh(0xc9633c, 0xf2d091);
    vinyl.position.y = 0.014;
    fallbackPlatterVisuals.add(vinyl);
  }

  // Tonearm assembly
  const tonearmBase = new THREE.Group();
  tonearmBase.position.set(0.155, 0.102, -0.095);
  fallbackGroup.add(tonearmBase);

  const gimbal = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.024, 16), chromeMat);
  tonearmBase.add(gimbal);

  const armShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.21, 8), chromeMat);
  armShaft.rotation.x = Math.PI / 2;
  armShaft.position.set(-0.025, 0.02, 0.085);
  armShaft.rotation.z = 0.26;
  tonearmBase.add(armShaft);

  const counterweight = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.024, 12), chromeMat);
  counterweight.rotation.x = Math.PI / 2;
  counterweight.position.set(0.005, 0.02, -0.026);
  tonearmBase.add(counterweight);

  const headshell = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.008, 0.032), brushedMat);
  headshell.position.set(-0.056, 0.016, 0.185);
  headshell.rotation.y = 0.32;
  tonearmBase.add(headshell);

  // Pitch slider & power LED
  const sliderTrack = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.004, 0.09), chromeMat);
  sliderTrack.position.set(0.165, 0.098, 0.08);
  fallbackGroup.add(sliderTrack);

  const powerLed = new THREE.Mesh(
    new THREE.SphereGeometry(0.006, 8, 8),
    new THREE.MeshStandardMaterial({ color: 0xff6238, emissive: 0xff4518, emissiveIntensity: 1.5 })
  );
  powerLed.position.set(-0.185, 0.098, 0.13);
  fallbackGroup.add(powerLed);

  // Hinged smoked-acrylic dust cover angled open
  const coverMat = new THREE.MeshPhysicalMaterial({
    color: 0xbac4cc,
    transparent: true,
    opacity: 0.28,
    roughness: 0.12,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });
  const dustCoverPivot = new THREE.Group();
  dustCoverPivot.position.set(0, 0.09, -0.175);
  dustCoverPivot.rotation.x = -0.68;
  fallbackGroup.add(dustCoverPivot);

  const coverTop = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.008, 0.34), coverMat);
  coverTop.position.set(0, 0.055, 0.17);
  dustCoverPivot.add(coverTop);

  for (const side of [-1, 1]) {
    const coverSide = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.055, 0.34), coverMat);
    coverSide.position.set(side * 0.221, 0.028, 0.17);
    dustCoverPivot.add(coverSide);
  }

  enableShadows(group);

  const disposeTracker = attachPropDisposeTracker(group, fallbackGroup);

  void loadRawGlb('./models/prop_turntable.glb').then((asset) => {
    const isDisposed = disposeTracker.isDisposed();
    disposeTracker.cleanup();
    if (isDisposed || !asset) return;

    const glbTurntable = cloneGlbNormalized(asset, {
      targetLength: 0.45,
      rotationY: 0,
      castShadow: true,
      receiveShadow: true,
    });
    glbTurntable.name = 'TurntableGlb';
    prepareGlbPropInstance(glbTurntable);

    if (!withVinyl) {
      const vinylNode = glbTurntable.getObjectByName('Turntable_VinylLP');
      if (vinylNode) vinylNode.visible = false;
    }

    glbTurntable.updateMatrixWorld(true);
    const glbPlatterMesh = glbTurntable.getObjectByName('Turntable_Platter');
    const platterCenter = new THREE.Vector3(-0.045, 0.09, -0.004);
    if (glbPlatterMesh) {
      const platterBox = new THREE.Box3().setFromObject(glbPlatterMesh);
      if (!platterBox.isEmpty()) {
        platterBox.getCenter(platterCenter);
      }
    }

    fallbackGroup.visible = false;
    fallbackPlatterVisuals.visible = false;

    const savedRotY = platter.rotation.y;
    platter.rotation.y = 0;
    platter.position.set(platterCenter.x, 0.09, platterCenter.z);

    group.add(glbTurntable);
    let root: THREE.Object3D = group;
    while (root.parent) root = root.parent;
    root.updateMatrixWorld(true);

    const spinningPartNames = [
      'Turntable_Platter',
      'Turntable_PlatterMat',
      'Turntable_Spindle',
      'Turntable_StrobeBand',
      'Turntable_StrobeDots',
      'Turntable_VinylLP',
    ];
    for (const partName of spinningPartNames) {
      const part = glbTurntable.getObjectByName(partName);
      if (part) {
        platter.attach(part);
      }
    }

    platter.rotation.y = savedRotY;
  });

  return group;
}

/**
 * Slatted wooden crate stuffed with colorful angled vinyl record sleeves.
 */
export function createVinylCrate(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'VinylCrate';

  const crateWoodMat = new THREE.MeshStandardMaterial({ color: 0x8f6640, roughness: 0.85 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x6b4a2d, roughness: 0.88 });

  // Bottom slats resting at y = 0
  for (let i = -1; i <= 1; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.018, 0.11), darkWoodMat);
    slat.position.set(0, 0.009, i * 0.125);
    group.add(slat);
  }

  // Corner posts
  for (const [cx, cz] of [
    [-0.18, -0.18],
    [0.18, -0.18],
    [-0.18, 0.18],
    [0.18, 0.18],
  ] as [number, number][]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.32, 0.028), darkWoodMat);
    post.position.set(cx, 0.16, cz);
    group.add(post);
  }

  // Horizontal side slats (3 tiers)
  for (let tier = 0; tier < 3; tier++) {
    const y = 0.065 + tier * 0.095;
    for (const side of [-1, 1]) {
      const fb = new THREE.Mesh(new THREE.BoxGeometry(0.39, 0.065, 0.016), crateWoodMat);
      fb.position.set(0, y, side * 0.19);
      group.add(fb);

      const lr = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.065, 0.39), crateWoodMat);
      lr.position.set(side * 0.19, y, 0);
      group.add(lr);
    }
  }

  // Stuffed colorful angled record sleeves
  const sleeveColors = [
    0xc4493b, 0x3b727a, 0xd8a346, 0x262933, 0x7b4c6e, 0x5c8055,
    0xcf6a3c, 0x455f88, 0xe0cbb2, 0x8f2c2c, 0x3d4849, 0xd48d55,
  ];
  for (let i = 0; i < sleeveColors.length; i++) {
    const sleeveMat = new THREE.MeshStandardMaterial({
      color: sleeveColors[i],
      roughness: 0.72,
    });
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.315, 0.315, 0.007), sleeveMat);
    const zPos = -0.135 + i * 0.023;
    const tilt = -0.16 + (i / sleeveColors.length) * 0.34;
    sleeve.position.set((i % 3 - 1) * 0.008, 0.19, zPos);
    sleeve.rotation.x = tilt;
    group.add(sleeve);
  }

  // Half-pulled vinyl edge peeking out of front sleeve
  const peekingDisc = createVinylDiscMesh(0xd99b38, 0x1a1c20);
  peekingDisc.rotation.x = Math.PI / 2 + 0.16;
  peekingDisc.position.set(0.01, 0.25, 0.115);
  group.add(peekingDisc);

  enableShadows(group);
  return group;
}

/**
 * Shattered black vinyl shards + torn album sleeve on floor (Act 1 rewind puzzle).
 */
export function createBrokenVinylCluster(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BrokenVinylCluster';

  const vinylMat = new THREE.MeshPhysicalMaterial({
    color: 0x101114,
    roughness: 0.22,
    metalness: 0.15,
    clearcoat: 0.7,
    clearcoatRoughness: 0.2,
  });

  // Torn sleeve lying on the floor
  const sleeveTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#2a333d';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#c85a32';
    ctx.beginPath();
    ctx.arc(w * 0.45, h * 0.48, 66, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ede2cf';
    ctx.font = 'bold 24px serif';
    ctx.fillText('OCTOBER', 26, 46);
    ctx.fillText('STATIC', 26, 74);
  });
  const sleeveMat = sleeveTex
    ? new THREE.MeshStandardMaterial({ map: sleeveTex, roughness: 0.85 })
    : new THREE.MeshStandardMaterial({ color: 0x2a333d, roughness: 0.85 });

  const tornShape = new THREE.Shape();
  tornShape.moveTo(-0.16, -0.16);
  tornShape.lineTo(0.14, -0.16);
  tornShape.lineTo(0.16, 0.04);
  tornShape.lineTo(0.05, 0.08);
  tornShape.lineTo(0.02, 0.16);
  tornShape.lineTo(-0.16, 0.15);
  tornShape.closePath();

  const sleeveGeo = new THREE.ExtrudeGeometry(tornShape, { depth: 0.005, bevelEnabled: false });
  sleeveGeo.rotateX(-Math.PI / 2);
  const sleeveMesh = new THREE.Mesh(sleeveGeo, sleeveMat);
  sleeveMesh.position.set(-0.16, 0.003, -0.05);
  sleeveMesh.rotation.y = 0.28;
  group.add(sleeveMesh);

  // Cracked central label core
  const labelRing = new THREE.Mesh(
    new THREE.CylinderGeometry(0.052, 0.052, 0.005, 18, 1, false, 0.2, Math.PI * 1.45),
    new THREE.MeshStandardMaterial({ color: 0xc96c3b, roughness: 0.65 })
  );
  labelRing.position.set(0.09, 0.004, 0.03);
  labelRing.rotation.y = 0.6;
  group.add(labelRing);

  // 7 jagged vinyl pie-wedge shards scattered around
  const shardSpecs: [number, number, number, number, number][] = [
    [0.14, 0.06, 0.2, 0.15, 0.78],
    [0.21, -0.04, 1.45, 0.13, 0.62],
    [0.04, 0.16, -0.9, 0.14, 0.72],
    [-0.02, 0.04, 2.3, 0.11, 0.55],
    [0.17, 0.17, 0.65, 0.1, 0.5],
    [-0.12, 0.18, -2.1, 0.12, 0.6],
    [0.27, 0.08, 3.1, 0.09, 0.45],
  ];
  for (const [sx, sz, rotY, rad, arc] of shardSpecs) {
    const s = new THREE.Shape();
    s.moveTo(0, 0);
    s.lineTo(rad, 0);
    s.lineTo(rad * Math.cos(arc * 0.55), rad * Math.sin(arc * 0.55));
    s.lineTo(rad * Math.cos(arc), rad * Math.sin(arc));
    s.lineTo(rad * 0.35 * Math.cos(arc * 0.8), rad * 0.35 * Math.sin(arc * 0.8));
    s.closePath();

    const shardGeo = new THREE.ExtrudeGeometry(s, { depth: 0.004, bevelEnabled: false });
    shardGeo.rotateX(-Math.PI / 2);
    const shard = new THREE.Mesh(shardGeo, vinylMat);
    shard.position.set(sx, 0.0025, sz);
    shard.rotation.y = rotY;
    group.add(shard);
  }

  enableShadows(group);
  return group;
}

/**
 * Two-tier Marshall-style guitar amp cabinet + head with knobs & grillcloth.
 */
export function createAmpStack(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'AmpStack';

  const tolexMat = new THREE.MeshStandardMaterial({ color: 0x1a1a1d, roughness: 0.82 });
  const goldPanelMat = new THREE.MeshStandardMaterial({ color: 0xcba655, roughness: 0.34, metalness: 0.72 });
  const pipingMat = new THREE.MeshStandardMaterial({ color: 0xe3dccb, roughness: 0.6 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xb89648, roughness: 0.4, metalness: 0.8 });

  const grillTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
    ctx.fillStyle = '#2d2924';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#4a433a';
    for (let y = 0; y < h; y += 6) {
      for (let x = (y % 12 === 0 ? 0 : 3); x < w; x += 6) {
        ctx.fillRect(x, y, 3, 3);
      }
    }
  });
  const grillMat = grillTex
    ? new THREE.MeshStandardMaterial({ map: grillTex, roughness: 0.92 })
    : new THREE.MeshStandardMaterial({ color: 0x35302a, roughness: 0.92 });

  // Lower 4x12 Cabinet (0.76m wide x 0.76m tall x 0.36m deep)
  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.76, 0.36), tolexMat);
  cabBody.position.y = 0.38;
  group.add(cabBody);

  const grill = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.68, 0.02), grillMat);
  grill.position.set(0, 0.38, 0.175);
  group.add(grill);

  const piping = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.7, 0.012), pipingMat);
  piping.position.set(0, 0.38, 0.17);
  group.add(piping);

  // Subtle speaker cone silhouettes behind grill
  const coneMat = new THREE.MeshStandardMaterial({ color: 0x161618, roughness: 0.9 });
  for (const sx of [-0.17, 0.17]) {
    for (const sy of [0.22, 0.54]) {
      const cone = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.05, 0.015, 16), coneMat);
      cone.rotation.x = Math.PI / 2;
      cone.position.set(sx, sy, 0.184);
      group.add(cone);
    }
  }

  // Logo badge
  const badge = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.042, 0.014), pipingMat);
  badge.position.set(0, 0.58, 0.19);
  group.add(badge);

  // Top Amp Head (0.72m wide x 0.28m tall x 0.28m deep)
  const headBody = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.28, 0.28), tolexMat);
  headBody.position.y = 0.9;
  group.add(headBody);

  const headGrill = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.12, 0.018), grillMat);
  headGrill.position.set(0, 0.95, 0.136);
  group.add(headGrill);

  const facePlate = new THREE.Mesh(new THREE.BoxGeometry(0.64, 0.085, 0.02), goldPanelMat);
  facePlate.position.set(0, 0.83, 0.136);
  group.add(facePlate);

  // Knobs
  for (let i = 0; i < 7; i++) {
    const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.014, 0.02, 12), brassMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(-0.22 + i * 0.068, 0.83, 0.15);
    group.add(knob);
  }

  // Glowing red jewel power lamp
  const jewel = new THREE.Mesh(
    new THREE.SphereGeometry(0.012, 10, 10),
    new THREE.MeshStandardMaterial({ color: 0xff2b1f, emissive: 0xff2010, emissiveIntensity: 1.8 })
  );
  jewel.position.set(0.26, 0.83, 0.148);
  group.add(jewel);

  // Carry handle on top
  const handle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.025, 0.03), tolexMat);
  handle.position.set(0, 1.055, 0);
  group.add(handle);

  enableShadows(group);
  return group;
}

/**
 * Indie drum kit: kick drum, snare, rack & floor toms, brass cymbals on stands, throne stool.
 */
export function createDrumKit(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DrumKit';

  const shellMat = new THREE.MeshPhysicalMaterial({
    color: 0x264c5a,
    roughness: 0.34,
    metalness: 0.25,
    clearcoat: 0.55,
  });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xeae4d3, roughness: 0.78 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce3ea, roughness: 0.2, metalness: 0.9 });
  const brassMat = new THREE.MeshStandardMaterial({ color: 0xd2a84b, roughness: 0.28, metalness: 0.86 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1b1c1f, roughness: 0.82 });

  // Kick drum front head texture
  const kickTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#eae4d3';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#252422';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2, h / 2, 112, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#252422';
    ctx.font = 'bold 28px serif';
    ctx.textAlign = 'center';
    ctx.fillText('VELVET', w / 2, h / 2 - 8);
    ctx.fillText('STATIC', w / 2, h / 2 + 24);
  });
  const kickHeadMat = kickTex
    ? new THREE.MeshStandardMaterial({ map: kickTex, roughness: 0.75 })
    : headMat;

  // Kick drum resting on floor (radius 0.32)
  const kick = new THREE.Group();
  kick.position.set(0, 0.33, 0.06);
  group.add(kick);

  const kickShell = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.44, 24), shellMat);
  kickShell.rotation.x = Math.PI / 2;
  kick.add(kickShell);

  const kickFront = new THREE.Mesh(new THREE.CylinderGeometry(0.305, 0.305, 0.015, 24), kickHeadMat);
  kickFront.rotation.x = Math.PI / 2;
  kickFront.position.z = 0.22;
  kick.add(kickFront);

  for (const side of [-1, 1]) {
    const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.016, 8, 24), darkMat);
    hoop.position.z = side * 0.22;
    kick.add(hoop);
    const spur = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.28, 6), chromeMat);
    spur.position.set(side * 0.3, -0.2, 0.14);
    spur.rotation.z = side * 0.5;
    kick.add(spur);
  }

  // Rack tom mounted above kick
  const rackTom = new THREE.Group();
  rackTom.position.set(-0.16, 0.82, 0.05);
  rackTom.rotation.x = 0.26;
  group.add(rackTom);
  rackTom.add(new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.22, 20), shellMat));
  const rackHead = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.155, 0.01, 20), headMat);
  rackHead.position.y = 0.112;
  rackTom.add(rackHead);

  // Tom mount post
  const tomPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.26, 8), chromeMat);
  tomPost.position.set(-0.08, 0.68, 0.04);
  group.add(tomPost);

  // Floor tom on right (-X from drummer perspective, +X in front view)
  const floorTom = new THREE.Group();
  floorTom.position.set(0.48, 0.45, -0.08);
  group.add(floorTom);
  floorTom.add(new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.38, 20), shellMat));
  const floorHead = new THREE.Mesh(new THREE.CylinderGeometry(0.205, 0.205, 0.01, 20), headMat);
  floorHead.position.y = 0.192;
  floorTom.add(floorHead);
  for (let a = 0; a < 3; a++) {
    const ang = (a / 3) * Math.PI * 2;
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.46, 6), chromeMat);
    leg.position.set(Math.cos(ang) * 0.22, -0.22, Math.sin(ang) * 0.22);
    floorTom.add(leg);
  }

  // Snare drum on tripod stand (left of drummer)
  const snareGroup = new THREE.Group();
  snareGroup.position.set(-0.42, 0.62, -0.18);
  group.add(snareGroup);
  const snareShell = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.14, 20), chromeMat);
  snareGroup.add(snareShell);
  const snareHead = new THREE.Mesh(new THREE.CylinderGeometry(0.175, 0.175, 0.01, 20), headMat);
  snareHead.position.y = 0.072;
  snareGroup.add(snareHead);
  const snarePole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.55, 8), chromeMat);
  snarePole.position.y = -0.34;
  snareGroup.add(snarePole);

  // Helper for tripod stand base
  const addTripod = (x: number, z: number, height: number): void => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, height, 8), chromeMat);
    pole.position.set(x, height * 0.5, z);
    group.add(pole);
    for (let i = 0; i < 3; i++) {
      const ang = (i / 3) * Math.PI * 2;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 6), chromeMat);
      leg.position.set(x + Math.cos(ang) * 0.12, 0.1, z + Math.sin(ang) * 0.12);
      leg.rotation.z = Math.cos(ang) * -0.8;
      leg.rotation.x = Math.sin(ang) * 0.8;
      group.add(leg);
    }
  };

  // Hi-hat stand + twin cymbals
  addTripod(-0.62, -0.02, 0.95);
  for (const hy of [0.92, 0.94]) {
    const hat = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.18, 0.01, 20), brassMat);
    hat.position.set(-0.62, hy, -0.02);
    group.add(hat);
  }

  // Crash cymbal stand (left-front)
  addTripod(-0.5, 0.32, 1.15);
  const crash = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.24, 0.014, 24), brassMat);
  crash.position.set(-0.5, 1.16, 0.32);
  crash.rotation.set(0.16, 0, -0.14);
  group.add(crash);

  // Ride cymbal stand (right-front)
  addTripod(0.54, 0.24, 1.06);
  const ride = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.27, 0.015, 24), brassMat);
  ride.position.set(0.54, 1.07, 0.24);
  ride.rotation.set(0.18, 0, 0.18);
  group.add(ride);

  // Drum stool / throne
  addTripod(0, -0.58, 0.48);
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.08, 18), darkMat);
  seat.position.set(0, 0.52, -0.58);
  group.add(seat);

  enableShadows(group);
  return group;
}

/**
 * Offset indie-rock Jaguar/Jazzmaster electric guitar silhouette with neck,
 * headstock, tortoiseshell pickguard, and 6 strings. Upright, base at y = 0.
 */
export function createElectricGuitar(bodyColor = 0xc94a38): THREE.Group {
  const group = new THREE.Group();
  group.name = 'ElectricGuitar';

  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = 'ElectricGuitarFallback';
  group.add(fallbackGroup);

  const bodyMat = new THREE.MeshPhysicalMaterial({
    color: bodyColor,
    roughness: 0.25,
    metalness: 0.18,
    clearcoat: 0.72,
    clearcoatRoughness: 0.16,
  });
  const pickguardMat = new THREE.MeshStandardMaterial({ color: 0x5c2319, roughness: 0.38 });
  const mapleMat = new THREE.MeshStandardMaterial({ color: 0xd8b47c, roughness: 0.56 });
  const rosewoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2318, roughness: 0.72 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe3e8ee, roughness: 0.16, metalness: 0.92 });
  const pickupMat = new THREE.MeshStandardMaterial({ color: 0xebe4d4, roughness: 0.5 });

  // Offset Jazzmaster/Jaguar body silhouette
  const bodyShape = new THREE.Shape();
  bodyShape.moveTo(0, 0.01);
  bodyShape.bezierCurveTo(0.14, 0.01, 0.19, 0.1, 0.175, 0.21); // Lower right bout
  bodyShape.bezierCurveTo(0.16, 0.28, 0.11, 0.31, 0.105, 0.36); // Waist
  bodyShape.bezierCurveTo(0.11, 0.41, 0.155, 0.45, 0.125, 0.51); // Upper right horn (lower cutaway)
  bodyShape.bezierCurveTo(0.1, 0.54, 0.06, 0.48, 0.038, 0.47);
  bodyShape.lineTo(-0.038, 0.47);
  bodyShape.bezierCurveTo(-0.065, 0.51, -0.095, 0.57, -0.135, 0.55); // Offset upper left horn
  bodyShape.bezierCurveTo(-0.165, 0.53, -0.145, 0.43, -0.125, 0.34); // Offset waist
  bodyShape.bezierCurveTo(-0.135, 0.25, -0.19, 0.19, -0.18, 0.09); // Offset lower left bout
  bodyShape.bezierCurveTo(-0.17, 0.02, -0.08, 0.01, 0, 0.01);

  const bodyGeo = new THREE.ExtrudeGeometry(bodyShape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.007,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -0.019);
  const body = new THREE.Mesh(bodyGeo, bodyMat);
  fallbackGroup.add(body);

  // Pickguard overlay
  const pg = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.26, 0.005), pickguardMat);
  pg.position.set(0.015, 0.31, 0.026);
  pg.rotation.z = -0.1;
  fallbackGroup.add(pg);

  // Chrome control plate & bridge/tremolo
  const ctrlPlate = new THREE.Mesh(new THREE.BoxGeometry(0.048, 0.14, 0.006), chromeMat);
  ctrlPlate.position.set(0.095, 0.18, 0.028);
  ctrlPlate.rotation.z = 0.22;
  fallbackGroup.add(ctrlPlate);

  const tremolo = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.08, 0.008), chromeMat);
  tremolo.position.set(0, 0.11, 0.027);
  fallbackGroup.add(tremolo);

  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.014, 0.014), chromeMat);
  bridge.position.set(0, 0.21, 0.03);
  fallbackGroup.add(bridge);

  // Two offset single-coil pickups
  for (const py of [0.26, 0.36]) {
    const pickup = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.026, 0.014), pickupMat);
    pickup.position.set(0, py, 0.03);
    fallbackGroup.add(pickup);
  }

  // Maple neck & rosewood fretboard
  const neck = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.48, 0.018), mapleMat);
  neck.position.set(0, 0.69, 0.008);
  fallbackGroup.add(neck);

  const fretboard = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.49, 0.006), rosewoodMat);
  fretboard.position.set(0, 0.68, 0.02);
  fallbackGroup.add(fretboard);

  // Fret wires
  for (let f = 0; f < 14; f++) {
    const fret = new THREE.Mesh(new THREE.BoxGeometry(0.043, 0.002, 0.002), chromeMat);
    fret.position.set(0, 0.46 + f * 0.032, 0.024);
    fallbackGroup.add(fret);
  }

  // Offset headstock + 6 chrome tuners
  const headstock = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.16, 0.016), mapleMat);
  headstock.position.set(0.012, 1.0, 0.004);
  headstock.rotation.z = -0.06;
  fallbackGroup.add(headstock);

  for (let t = 0; t < 6; t++) {
    const peg = new THREE.Mesh(new THREE.CylinderGeometry(0.007, 0.007, 0.02, 8), chromeMat);
    peg.rotation.z = Math.PI / 2;
    peg.position.set(-0.035, 0.94 + t * 0.022, 0.004);
    fallbackGroup.add(peg);
  }

  // 6 metallic strings
  for (let s = 0; s < 6; s++) {
    const sx = -0.016 + s * 0.0064;
    const str = new THREE.Mesh(new THREE.CylinderGeometry(0.0008, 0.0008, 0.73, 4), chromeMat);
    str.position.set(sx, 0.575, 0.029);
    fallbackGroup.add(str);
  }

  enableShadows(group);

  const disposeTracker = attachPropDisposeTracker(group, fallbackGroup);

  void loadRawGlb('./models/prop_electric_guitar.glb').then((asset) => {
    const isDisposed = disposeTracker.isDisposed();
    disposeTracker.cleanup();
    if (isDisposed || !asset) return;

    const glbGuitar = cloneGlbNormalized(asset, {
      targetHeight: 1.05,
      rotationY: 0,
      castShadow: true,
      receiveShadow: true,
    });
    glbGuitar.name = 'ElectricGuitarGlb';
    prepareGlbPropInstance(glbGuitar);

    fallbackGroup.visible = false;
    group.add(glbGuitar);
  });

  return group;
}

/**
 * Weighted-base boom mic stand with silver wire-mesh microphone.
 */
export function createMicStand(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'MicStand';

  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.72, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xdce2e8, roughness: 0.2, metalness: 0.9 });
  const meshMat = new THREE.MeshStandardMaterial({ color: 0xc2c8ce, roughness: 0.38, metalness: 0.8 });

  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.028, 20), ironMat);
  base.position.y = 0.014;
  group.add(base);

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.014, 1.24, 10), chromeMat);
  shaft.position.y = 0.63;
  group.add(shaft);

  const clutch = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.045, 10), ironMat);
  clutch.position.y = 0.78;
  group.add(clutch);

  const boomPivot = new THREE.Group();
  boomPivot.position.set(0, 1.24, 0);
  boomPivot.rotation.x = 0.48;
  group.add(boomPivot);

  const boomArm = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.62, 8), chromeMat);
  boomArm.rotation.x = Math.PI / 2;
  boomArm.position.z = 0.14;
  boomPivot.add(boomArm);

  const counterWeight = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.05, 10), ironMat);
  counterWeight.rotation.x = Math.PI / 2;
  counterWeight.position.z = -0.17;
  boomPivot.add(counterWeight);

  const micBody = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.011, 0.12, 12), ironMat);
  micBody.rotation.x = Math.PI / 2 - 0.35;
  micBody.position.set(0, 0.025, 0.44);
  boomPivot.add(micBody);

  const micBall = new THREE.Mesh(new THREE.SphereGeometry(0.024, 14, 12), meshMat);
  micBall.position.set(0, 0.048, 0.5);
  boomPivot.add(micBall);

  enableShadows(group);
  return group;
}

/**
 * Canvas-textured glowing neon sign tube frame + emissive glow.
 * Centered at origin facing +Z.
 */
export function createNeonSign(text: string, colorHex: string): THREE.Group {
  const group = new THREE.Group();
  group.name = 'NeonSign';

  const color = new THREE.Color(colorHex);
  const width = Math.max(1.1, Math.min(3.2, 0.36 + text.length * 0.14));
  const height = 0.56;

  // Dark metal backing plate
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.7, metalness: 0.5 });
  const backing = new THREE.Mesh(new THREE.BoxGeometry(width, height, 0.04), frameMat);
  group.add(backing);

  const signTex = makeCanvasTexture(512, 160, (ctx, w, h) => {
    ctx.fillStyle = '#0e0f14';
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = colorHex;
    ctx.shadowColor = colorHex;
    ctx.shadowBlur = 18;
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);

    ctx.font = 'bold 54px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = colorHex;
    ctx.fillText(text, w / 2, h / 2 + 2);

    ctx.shadowBlur = 4;
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.65;
    ctx.fillText(text, w / 2, h / 2 + 2);
  });

  const faceMat = signTex
    ? new THREE.MeshBasicMaterial({ map: signTex })
    : new THREE.MeshBasicMaterial({ color });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width - 0.06, height - 0.06), faceMat);
  face.position.z = 0.022;
  group.add(face);

  // Physical glowing neon border tubes
  const tubeMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 2.0,
    roughness: 0.2,
  });

  for (const sy of [-1, 1]) {
    const hTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, width - 0.04, 8), tubeMat);
    hTube.rotation.z = Math.PI / 2;
    hTube.position.set(0, sy * (height * 0.5 - 0.03), 0.032);
    group.add(hTube);
  }
  for (const sx of [-1, 1]) {
    const vTube = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, height - 0.04, 8), tubeMat);
    vTube.position.set(sx * (width * 0.5 - 0.03), 0, 0.032);
    group.add(vTube);
  }

  // Subtle tinted neon spill light
  const glowLight = new THREE.PointLight(color, 1.2, 4.5, 1.8);
  glowLight.position.set(0, 0, 0.35);
  group.add(glowLight);

  enableShadows(group);
  return group;
}

function buildAutumnTreeFallback(seed: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'AutumnTreeFallback';
  const rand = mulberry32(seed);

  const barkMat = new THREE.MeshStandardMaterial({ color: 0x453126, roughness: 0.92, flatShading: true });
  const leafPalette = [0xc94a28, 0xd97826, 0xe39e32, 0xa82e22, 0xb8621e];
  const leafMats = leafPalette.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.84, flatShading: true })
  );

  // Exposed surface roots
  for (let r = 0; r < 4; r++) {
    const ang = (r / 4) * Math.PI * 2 + rand() * 0.4;
    const root = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.11, 0.55, 6), barkMat);
    root.position.set(Math.cos(ang) * 0.24, 0.12, Math.sin(ang) * 0.24);
    root.rotation.z = Math.cos(ang) * 0.95;
    root.rotation.x = Math.sin(ang) * -0.95;
    group.add(root);
  }

  // Segmented twisted trunk
  let curX = 0;
  let curY = 0;
  let curZ = 0;
  const trunkSegs = 3;
  for (let i = 0; i < trunkSegs; i++) {
    const segH = 0.9 + rand() * 0.25;
    const rBot = 0.24 - i * 0.045;
    const rTop = rBot - 0.04;
    const tiltX = (rand() - 0.5) * 0.18;
    const tiltZ = (rand() - 0.5) * 0.18;

    const seg = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, segH, 7), barkMat);
    seg.position.set(curX + tiltZ * segH * 0.3, curY + segH * 0.48, curZ - tiltX * segH * 0.3);
    seg.rotation.set(tiltX, rand() * 0.5, tiltZ);
    group.add(seg);

    curX += tiltZ * segH * 0.6;
    curY += segH * 0.92;
    curZ -= tiltX * segH * 0.6;
  }

  // Diverging branches + foliage clusters at tips
  const branchCount = 5;
  for (let b = 0; b < branchCount; b++) {
    const az = (b / branchCount) * Math.PI * 2 + (rand() - 0.5) * 0.45;
    const len = 1.15 + rand() * 0.45;
    const pitch = 0.55 + rand() * 0.35;

    const branchGroup = new THREE.Group();
    branchGroup.position.set(curX, curY - 0.25 + (b % 2) * 0.22, curZ);
    branchGroup.rotation.y = az;
    group.add(branchGroup);

    const branchMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.1, len, 6), barkMat);
    branchMesh.position.set(Math.sin(pitch) * len * 0.45, Math.cos(pitch) * len * 0.45, 0);
    branchMesh.rotation.z = -pitch;
    branchGroup.add(branchMesh);

    const tipX = Math.sin(pitch) * len * 0.92;
    const tipY = Math.cos(pitch) * len * 0.92;

    // 3 layered painterly foliage puffs per branch
    for (let c = 0; c < 3; c++) {
      const radius = 0.52 + rand() * 0.36;
      const puffMat = leafMats[Math.floor(rand() * leafMats.length)];
      const puff = new THREE.Mesh(new THREE.IcosahedronGeometry(radius, 1), puffMat);
      puff.scale.set(1.1 + rand() * 0.25, 0.72 + rand() * 0.22, 1.05 + rand() * 0.25);
      puff.position.set(
        tipX + (rand() - 0.5) * 0.55,
        tipY + (rand() - 0.3) * 0.38,
        (rand() - 0.5) * 0.55
      );
      puff.rotation.set(rand() * 2, rand() * 2, rand() * 2);
      branchGroup.add(puff);
    }
  }

  // Crown canopy puff
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(0.85, 1), leafMats[1]);
  crown.scale.set(1.25, 0.75, 1.2);
  crown.position.set(curX, curY + 0.95, curZ);
  group.add(crown);

  enableShadows(group);
  return group;
}

/**
 * Twisted painterly autumn tree with deterministic seeded branches & layered
 * warm amber/crimson/ochre foliage clusters. Grounded at y = 0.
 */
export function createAutumnTree(seed = 1): THREE.Group {
  const group = new THREE.Group();
  group.name = 'AutumnTree';

  const fallbackGroup = buildAutumnTreeFallback(seed);
  group.add(fallbackGroup);

  const rand = mulberry32(seed + 101);
  const tintPalette = [0xc96b24, 0x9e3322, 0xd48f2a];
  const mapleTint = tintPalette[Math.floor(rand() * tintPalette.length)];
  const yawOffset = rand() * Math.PI * 2;
  const modelUrl =
    Math.abs(Math.floor(seed)) % 2 === 0
      ? './models/tree_autumn_1.glb'
      : './models/tree_autumn_2.glb';

  const disposeTracker = attachPropDisposeTracker(group, fallbackGroup);

  void loadRawPropGlb(modelUrl).then((template) => {
    const isDisposed = disposeTracker.isDisposed();
    disposeTracker.cleanup();
    if (isDisposed || !template) return;

    const treeModel = cloneTreeNormalized(template, 7.4, yawOffset);
    treeModel.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      const tintMaterial = (mat: THREE.Material): THREE.Material => {
        const cloned = mat.clone();
        if (cloned instanceof THREE.MeshStandardMaterial) {
          cloned.color.setHex(mapleTint);
          cloned.roughness = Math.max(cloned.roughness, 0.84);
          cloned.metalness = 0.02;
          cloned.envMapIntensity = 0.9;
        }
        return cloned;
      };
      node.material = Array.isArray(node.material)
        ? node.material.map(tintMaterial)
        : tintMaterial(node.material);
    });

    treeModel.traverse((node) => {
      if (node instanceof THREE.Mesh) {
        node.castShadow = false;
        node.receiveShadow = true;
      }
    });
    fallbackGroup.visible = false;
    group.add(treeModel);
  });

  return group;
}

/**
 * Catenary wire + warm glowing fairy-light bulbs strung between provided points.
 */
export function createFairyLights(points: THREE.Vector3[], color = 0xffcf7a): THREE.Group {
  const group = new THREE.Group();
  group.name = 'FairyLights';

  if (points.length === 0) return group;

  const wireMat = new THREE.MeshStandardMaterial({ color: 0x1a1b1f, roughness: 0.8 });
  const bulbMat = new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  const addBulbAt = (pos: THREE.Vector3): void => {
    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.022, 6), wireMat);
    socket.position.set(pos.x, pos.y - 0.012, pos.z);
    group.add(socket);

    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8), bulbMat);
    bulb.position.set(pos.x, pos.y - 0.034, pos.z);
    group.add(bulb);
  };

  if (points.length === 1) {
    addBulbAt(points[0]);
    return group;
  }

  const midAccum = new THREE.Vector3();
  let midCount = 0;

  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[i];
    const p1 = points[i + 1];
    const dist = p0.distanceTo(p1);
    const sag = Math.min(0.45, dist * 0.14);
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    mid.y -= sag;

    midAccum.add(mid);
    midCount++;

    const curve = new THREE.QuadraticBezierCurve3(p0, mid, p1);
    const tubeGeo = new THREE.TubeGeometry(curve, Math.max(8, Math.ceil(dist * 6)), 0.005, 5, false);
    const wire = new THREE.Mesh(tubeGeo, wireMat);
    group.add(wire);

    const bulbCount = Math.max(2, Math.floor(dist / 0.42));
    for (let b = 1; b <= bulbCount; b++) {
      const t = b / (bulbCount + 1);
      addBulbAt(curve.getPoint(t));
    }
  }

  if (midCount > 0) {
    const light = new THREE.PointLight(color, 0.9, 6.5, 1.7);
    light.position.copy(midAccum.divideScalar(midCount));
    group.add(light);
  }

  return group;
}

/**
 * Striped coastal lighthouse with gallery rail, lantern glass room,
 * and rotating sweeping god-ray light beam sub-group named 'beamPivot'.
 */
export function createLighthouse(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'CoastalLighthouse';

  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x5c6066, roughness: 0.9 });
  const creamMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd0, roughness: 0.74 });
  const redStripeMat = new THREE.MeshStandardMaterial({ color: 0xa63129, roughness: 0.72 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1e2228, roughness: 0.5, metalness: 0.68 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xcbe4eb,
    transparent: true,
    opacity: 0.34,
    roughness: 0.1,
    metalness: 0.1,
    side: THREE.DoubleSide,
  });

  // Stone foundation plinth
  const basePlinth = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 1.1, 16), stoneMat);
  basePlinth.position.y = 0.55;
  group.add(basePlinth);

  // Striped tapered tower built in 4 alternating bands (total tower top at y = 11.1)
  const bands: { rBot: number; rTop: number; h: number; y: number; mat: THREE.Material }[] = [
    { rBot: 2.0, rTop: 1.78, h: 2.5, y: 2.35, mat: creamMat },
    { rBot: 1.78, rTop: 1.56, h: 2.5, y: 4.85, mat: redStripeMat },
    { rBot: 1.56, rTop: 1.34, h: 2.5, y: 7.35, mat: creamMat },
    { rBot: 1.34, rTop: 1.14, h: 2.5, y: 9.85, mat: redStripeMat },
  ];
  for (const b of bands) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(b.rTop, b.rBot, b.h, 20), b.mat);
    mesh.position.y = b.y;
    group.add(mesh);
  }

  // Entry door at base
  const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.75, 0.25), ironMat);
  doorFrame.position.set(0, 1.35, 1.98);
  group.add(doorFrame);

  // Small vertical porthole windows
  for (const wy of [4.8, 7.6]) {
    const win = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.56, 0.18), ironMat);
    win.position.set(0, wy, 1.52 - (wy - 4.8) * 0.08);
    group.add(win);
  }

  // Cantilevered gallery deck & railing at y = 11.2
  const galleryDeck = new THREE.Mesh(new THREE.CylinderGeometry(1.56, 1.24, 0.26, 24), ironMat);
  galleryDeck.position.y = 11.23;
  group.add(galleryDeck);

  const topRail = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.032, 8, 28), ironMat);
  topRail.rotation.x = Math.PI / 2;
  topRail.position.y = 12.02;
  group.add(topRail);

  const midRail = new THREE.Mesh(new THREE.TorusGeometry(1.52, 0.02, 8, 28), ironMat);
  midRail.rotation.x = Math.PI / 2;
  midRail.position.y = 11.68;
  group.add(midRail);

  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.68, 6), ironMat);
    post.position.set(Math.cos(ang) * 1.52, 11.68, Math.sin(ang) * 1.52);
    group.add(post);
  }

  // Lantern glass room
  const lanternBase = new THREE.Mesh(new THREE.CylinderGeometry(1.02, 1.04, 0.45, 20), ironMat);
  lanternBase.position.y = 11.58;
  group.add(lanternBase);

  const lanternGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.98, 0.98, 1.25, 20, 1, true), glassMat);
  lanternGlass.position.y = 12.42;
  group.add(lanternGlass);

  for (let m = 0; m < 8; m++) {
    const ang = (m / 8) * Math.PI * 2;
    const mullion = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 1.28, 6), ironMat);
    mullion.position.set(Math.cos(ang) * 0.99, 12.42, Math.sin(ang) * 0.99);
    group.add(mullion);
  }

  // Domed cap & finial spire
  const roofCap = new THREE.Mesh(new THREE.ConeGeometry(1.12, 0.85, 20), redStripeMat);
  roofCap.position.y = 13.45;
  group.add(roofCap);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.04, 0.65, 8), ironMat);
  finial.position.y = 14.12;
  group.add(finial);

  // Rotating sweeping god-ray light beam sub-group named 'beamPivot'
  const beamPivot = new THREE.Group();
  beamPivot.name = 'beamPivot';
  beamPivot.position.y = 12.42;
  group.add(beamPivot);

  const lensCore = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 16, 12),
    new THREE.MeshStandardMaterial({
      color: 0xfff5d6,
      emissive: 0xffd785,
      emissiveIntensity: 2.2,
    })
  );
  beamPivot.add(lensCore);

  const rayMat = new THREE.MeshBasicMaterial({
    color: 0xffe4a0,
    transparent: true,
    opacity: 0.19,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // Opposing sweeping volumetric light cones
  for (const dir of [-1, 1]) {
    const coneLen = 14.0;
    const coneGeo = new THREE.ConeGeometry(2.8, coneLen, 20, 1, true);
    coneGeo.translate(0, -coneLen * 0.5, 0);
    coneGeo.rotateX(dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    const beamCone = new THREE.Mesh(coneGeo, rayMat);
    beamCone.position.z = dir * 0.25;
    beamPivot.add(beamCone);
  }

  const lanternLight = new THREE.PointLight(0xffdc91, 2.2, 18, 1.5);
  beamPivot.add(lanternLight);

  enableShadows(group);
  return group;
}

/**
 * Retro glass/steel payphone booth with glowing marquee and coiled receiver cord.
 */
export function createPayphoneBooth(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'PayphoneBooth';

  const frameMat = new THREE.MeshStandardMaterial({ color: 0x3b585c, roughness: 0.42, metalness: 0.62 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xc5ccd1, roughness: 0.28, metalness: 0.85 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x1a1c1f, roughness: 0.72 });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0xaec9d1,
    transparent: true,
    opacity: 0.34,
    roughness: 0.14,
    side: THREE.DoubleSide,
  });

  // Floor plinth resting at y = 0
  const floor = new THREE.Mesh(new THREE.BoxGeometry(0.96, 0.04, 0.96), darkMat);
  floor.position.y = 0.02;
  group.add(floor);

  // Corner vertical posts
  for (const [cx, cz] of [
    [-0.45, -0.45],
    [0.45, -0.45],
    [-0.45, 0.45],
    [0.45, 0.45],
  ] as [number, number][]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.055, 2.24, 0.055), frameMat);
    post.position.set(cx, 1.14, cz);
    group.add(post);
  }

  // Lower metal panels + glass upper panels (Back, Left, Right)
  const sideConfigs: { pos: [number, number]; rotY: number }[] = [
    { pos: [0, -0.45], rotY: 0 },
    { pos: [-0.45, 0], rotY: Math.PI / 2 },
    { pos: [0.45, 0], rotY: Math.PI / 2 },
  ];
  for (const cfg of sideConfigs) {
    const panel = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.78, 0.03), frameMat);
    panel.position.set(cfg.pos[0], 0.43, cfg.pos[1]);
    panel.rotation.y = cfg.rotY;
    group.add(panel);

    const glass = new THREE.Mesh(new THREE.PlaneGeometry(0.82, 1.12), glassMat);
    glass.position.set(cfg.pos[0], 1.4, cfg.pos[1]);
    glass.rotation.y = cfg.rotY;
    group.add(glass);
  }

  // Slightly ajar front bifold door
  const doorPivot = new THREE.Group();
  doorPivot.position.set(-0.42, 0.04, 0.45);
  doorPivot.rotation.y = 0.35;
  group.add(doorPivot);
  const doorLower = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.76, 0.025), frameMat);
  doorLower.position.set(0.21, 0.39, 0);
  doorPivot.add(doorLower);
  const doorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.38, 1.1), glassMat);
  doorGlass.position.set(0.21, 1.35, 0);
  doorPivot.add(doorGlass);

  // Glowing TELEPHONE marquee header + roof cap
  const roof = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.08, 1.02), frameMat);
  roof.position.y = 2.3;
  group.add(roof);

  const marqueeTex = makeCanvasTexture(256, 64, (ctx, w, h) => {
    ctx.fillStyle = '#fff3d4';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#203845';
    ctx.lineWidth = 6;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#1d3240';
    ctx.font = 'bold 34px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TELEPHONE', w / 2, h / 2 + 2);
  });
  const marqueeMat = marqueeTex
    ? new THREE.MeshStandardMaterial({
        map: marqueeTex,
        emissive: 0xffdea0,
        emissiveMap: marqueeTex,
        emissiveIntensity: 0.85,
      })
    : new THREE.MeshStandardMaterial({ color: 0xfff3d4, emissive: 0xffdea0, emissiveIntensity: 0.7 });

  const marqueeBox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.24, 0.92), marqueeMat);
  marqueeBox.position.y = 2.14;
  group.add(marqueeBox);

  // Interior payphone box + shelf + handset + coiled receiver cord
  const shelf = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.035, 0.28), steelMat);
  shelf.position.set(0, 1.04, -0.28);
  group.add(shelf);

  const coinBox = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.38, 0.14), steelMat);
  coinBox.position.set(0, 1.35, -0.36);
  group.add(coinBox);

  const keypad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.14, 0.02), darkMat);
  keypad.position.set(0.02, 1.36, -0.285);
  group.add(keypad);

  // Handset resting on left cradle
  const handsetBar = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.22, 0.03), darkMat);
  handsetBar.position.set(-0.14, 1.39, -0.34);
  group.add(handsetBar);

  // Coiled armored receiver cord via helical curve
  const cordPts: THREE.Vector3[] = [];
  const turns = 12;
  for (let i = 0; i <= 48; i++) {
    const t = i / 48;
    const ang = t * Math.PI * 2 * turns;
    const y = 1.29 - t * 0.21;
    const z = -0.32 + Math.sin(t * Math.PI) * 0.05;
    cordPts.push(new THREE.Vector3(-0.12 + Math.cos(ang) * 0.012, y, z + Math.sin(ang) * 0.012));
  }
  const cordCurve = new THREE.CatmullRomCurve3(cordPts);
  const cord = new THREE.Mesh(new THREE.TubeGeometry(cordCurve, 44, 0.005, 5, false), steelMat);
  group.add(cord);

  const boothLight = new THREE.PointLight(0xffe0a3, 1.1, 3.6, 1.8);
  boothLight.position.set(0, 1.9, 0);
  group.add(boothLight);

  enableShadows(group);
  return group;
}

/**
 * Broadcast radio mixing console with sliders, dual turntables, glowing VU meters, and mic boom.
 */
export function createRadioConsole(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'RadioConsole';

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5d3924, roughness: 0.65 });
  const consoleMat = new THREE.MeshStandardMaterial({ color: 0x26292f, roughness: 0.52, metalness: 0.45 });
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xd0d6dc, roughness: 0.22, metalness: 0.88 });

  // Desk pedestal legs (resting at y = 0)
  for (const [lx, lz] of [
    [-0.95, -0.36],
    [-0.95, 0.36],
    [0.95, -0.36],
    [0.95, 0.36],
  ] as [number, number][]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.76, 0.06), consoleMat);
    leg.position.set(lx, 0.38, lz);
    group.add(leg);
  }

  // Main console desk deck
  const deskDeck = new THREE.Mesh(new THREE.BoxGeometry(2.12, 0.06, 0.88), woodMat);
  deskDeck.position.y = 0.77;
  group.add(deskDeck);

  // Sloped center mixing board chassis
  const mixerChassis = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.14, 0.68), consoleMat);
  mixerChassis.position.set(0, 0.85, 0.02);
  mixerChassis.rotation.x = 0.12;
  group.add(mixerChassis);

  // Channel sliders (faders)
  const sliderHeights = [0.65, 0.82, 0.35, 0.9, 0.55, 0.72, 0.4, 0.78];
  for (let i = 0; i < sliderHeights.length; i++) {
    const sx = -0.32 + i * 0.09;
    const track = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.006, 0.18), chromeMat);
    track.position.set(sx, 0.91, 0.17);
    track.rotation.x = 0.12;
    group.add(track);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.018, 0.022), chromeMat);
    const zOffset = 0.24 - sliderHeights[i] * 0.14;
    cap.position.set(sx, 0.922 + (0.17 - zOffset) * 0.12, zOffset);
    group.add(cap);

    // EQ pot knobs above fader
    for (let k = 0; k < 2; k++) {
      const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.016, 10), chromeMat);
      knob.position.set(sx, 0.945 - k * 0.012, -0.02 + k * 0.065);
      group.add(knob);
    }
  }

  // Meter bridge with glowing analog VU meters
  const meterBridge = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.14), consoleMat);
  meterBridge.position.set(0, 0.99, -0.25);
  meterBridge.rotation.x = -0.2;
  group.add(meterBridge);

  const vuTex = makeCanvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = '#ffe29c';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#33291e';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(w / 2, h + 12, 75, Math.PI * 1.18, Math.PI * 1.82);
    ctx.stroke();
    ctx.strokeStyle = '#c42b1c';
    ctx.beginPath();
    ctx.arc(w / 2, h + 12, 75, Math.PI * 1.62, Math.PI * 1.82);
    ctx.stroke();
    ctx.strokeStyle = '#1c1814';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(w / 2, h);
    ctx.lineTo(w * 0.64, 24);
    ctx.stroke();
  });
  const vuMat = vuTex
    ? new THREE.MeshStandardMaterial({
        map: vuTex,
        emissive: 0xffc663,
        emissiveMap: vuTex,
        emissiveIntensity: 1.0,
      })
    : new THREE.MeshStandardMaterial({ color: 0xffe29c, emissive: 0xffc663, emissiveIntensity: 0.9 });

  for (const vx of [-0.21, 0.0, 0.21]) {
    const vu = new THREE.Mesh(new THREE.PlaneGeometry(0.18, 0.085), vuMat);
    vu.position.set(vx, 1.0, -0.175);
    vu.rotation.x = -0.2;
    group.add(vu);
  }

  // Dual broadcast turntables (left & right wings)
  for (const [side, name] of [
    [-1, 'leftPlatter'],
    [1, 'rightPlatter'],
  ] as [number, string][]) {
    const tt = createTurntable(true);
    tt.scale.setScalar(0.95);
    tt.position.set(side * 0.74, 0.8, 0.04);
    const pl = tt.getObjectByName('platter');
    if (pl) pl.name = name;
    group.add(tt);
  }

  // Articulated broadcast mic boom arm
  const boomBase = new THREE.Group();
  boomBase.position.set(-0.34, 0.8, -0.35);
  group.add(boomBase);

  const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.42, 0.025), chromeMat);
  arm1.position.set(0, 0.2, 0.08);
  arm1.rotation.x = 0.35;
  boomBase.add(arm1);

  const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.4, 0.022), chromeMat);
  arm2.position.set(0.12, 0.42, 0.3);
  arm2.rotation.x = 1.15;
  arm2.rotation.z = -0.35;
  boomBase.add(arm2);

  const studioMic = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.12, 12), consoleMat);
  studioMic.position.set(0.22, 0.4, 0.48);
  studioMic.rotation.x = 0.4;
  boomBase.add(studioMic);

  enableShadows(group);
  return group;
}

/**
 * Vertical reel-to-reel / 4-track tape deck with spinning reels ('reelLeft', 'reelRight').
 */
export function createTapeReelDeck(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'TapeReelDeck';

  const fallbackGroup = new THREE.Group();
  fallbackGroup.name = 'TapeReelDeckFallback';
  group.add(fallbackGroup);

  const walnutMat = new THREE.MeshStandardMaterial({ color: 0x5d3924, roughness: 0.65 });
  const brushedAlumMat = new THREE.MeshStandardMaterial({ color: 0xbec4ca, roughness: 0.32, metalness: 0.78 });
  const darkPanelMat = new THREE.MeshStandardMaterial({ color: 0x1e2024, roughness: 0.56, metalness: 0.35 });
  const tapeMat = new THREE.MeshStandardMaterial({ color: 0x1a1513, roughness: 0.4 });

  // Cabinet angled slightly back for studio ergonomics, resting at y = 0
  const cabinet = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.54, 0.24), walnutMat);
  cabinet.position.y = 0.27;
  fallbackGroup.add(cabinet);

  const face = new THREE.Mesh(new THREE.BoxGeometry(0.41, 0.49, 0.018), brushedAlumMat);
  face.position.set(0, 0.27, 0.118);
  fallbackGroup.add(face);

  const lowerPanel = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.16, 0.02), darkPanelMat);
  lowerPanel.position.set(0, 0.11, 0.122);
  fallbackGroup.add(lowerPanel);

  // Twin spinning 7-inch reels kept directly on group so callers capturing
  // getObjectByName('reelLeft'/'reelRight') animate both fallback and GLB reels.
  const reelGroups: { reelLeft?: THREE.Group; reelRight?: THREE.Group } = {};
  const fallbackReels: THREE.Group[] = [];

  for (const [rx, name, fill] of [
    [-0.105, 'reelLeft', 0.085],
    [0.105, 'reelRight', 0.068],
  ] as [number, 'reelLeft' | 'reelRight', number][]) {
    const reel = new THREE.Group();
    reel.name = name;
    reel.position.set(rx, 0.38, 0.145);
    group.add(reel);
    reelGroups[name] = reel;

    const fallbackReelVisuals = new THREE.Group();
    fallbackReelVisuals.name = `${name}Fallback`;
    reel.add(fallbackReelVisuals);
    fallbackReels.push(fallbackReelVisuals);

    const backFlange = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.004, 24), brushedAlumMat);
    backFlange.rotation.x = Math.PI / 2;
    backFlange.position.z = -0.012;
    fallbackReelVisuals.add(backFlange);

    const tapeSpool = new THREE.Mesh(new THREE.CylinderGeometry(fill, fill, 0.016, 20), tapeMat);
    tapeSpool.rotation.x = Math.PI / 2;
    fallbackReelVisuals.add(tapeSpool);

    const frontFlange = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.095, 24), brushedAlumMat);
    frontFlange.position.z = 0.012;
    fallbackReelVisuals.add(frontFlange);

    // 3 spokes on front flange
    for (let s = 0; s < 3; s++) {
      const ang = (s / 3) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.06, 0.004), brushedAlumMat);
      spoke.position.set(Math.cos(ang) * 0.055, Math.sin(ang) * 0.055, 0.012);
      spoke.rotation.z = ang - Math.PI / 2;
      fallbackReelVisuals.add(spoke);
    }

    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.032, 12), brushedAlumMat);
    hub.rotation.x = Math.PI / 2;
    fallbackReelVisuals.add(hub);
  }

  // Headblock & tape path guides
  const headBlock = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.055, 0.03), brushedAlumMat);
  headBlock.position.set(0, 0.21, 0.135);
  fallbackGroup.add(headBlock);

  for (const gx of [-0.14, 0.14]) {
    const roller = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.024, 12), brushedAlumMat);
    roller.rotation.x = Math.PI / 2;
    roller.position.set(gx, 0.22, 0.135);
    fallbackGroup.add(roller);
  }

  // Glowing amber VU meters on lower transport panel
  const meterMat = new THREE.MeshStandardMaterial({
    color: 0xffdf96,
    emissive: 0xffb84d,
    emissiveIntensity: 1.0,
  });
  for (const mx of [-0.08, 0.08]) {
    const meter = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.048, 0.008), meterMat);
    meter.position.set(mx, 0.13, 0.132);
    fallbackGroup.add(meter);
  }

  // Transport buttons
  for (let b = 0; b < 5; b++) {
    const btn = new THREE.Mesh(new THREE.BoxGeometry(0.028, 0.022, 0.015), brushedAlumMat);
    btn.position.set(-0.08 + b * 0.04, 0.068, 0.134);
    fallbackGroup.add(btn);
  }

  enableShadows(group);

  const disposeTracker = attachPropDisposeTracker(group, fallbackGroup);

  void loadRawGlb('./models/prop_four_track.glb').then((asset) => {
    const isDisposed = disposeTracker.isDisposed();
    disposeTracker.cleanup();
    if (isDisposed || !asset) return;

    const glbDeck = cloneGlbNormalized(asset, {
      targetLength: 0.44,
      rotationY: 0,
      castShadow: true,
      receiveShadow: true,
    });
    glbDeck.name = 'FourTrackDeckGlb';
    prepareGlbPropInstance(glbDeck);

    // Compute cassette reel hub centers in glbDeck (= group) space before attaching
    glbDeck.updateMatrixWorld(true);
    const reelsNode = glbDeck.getObjectByName('FourTrack_CassetteReels');
    const slopeNode = glbDeck.getObjectByName('FourTrack_DeckSlope');
    const reelLeft = reelGroups.reelLeft;
    const reelRight = reelGroups.reelRight;

    if (reelsNode instanceof THREE.Mesh && reelLeft && reelRight) {
      reelsNode.geometry.computeBoundingBox();
      const bbox = reelsNode.geometry.boundingBox;
      const posAttr = reelsNode.geometry.getAttribute('position');

      if (bbox && posAttr && posAttr.count > 0) {
        const midX = (bbox.min.x + bbox.max.x) * 0.5;
        const leftBox = new THREE.Box3();
        const rightBox = new THREE.Box3();
        const tmp = new THREE.Vector3();

        for (let i = 0; i < posAttr.count; i++) {
          tmp.fromBufferAttribute(posAttr, i);
          if (tmp.x < midX) {
            leftBox.expandByPoint(tmp);
          } else {
            rightBox.expandByPoint(tmp);
          }
        }

        const worldScale = new THREE.Vector3(1, 1, 1);
        reelsNode.getWorldScale(worldScale);
        const worldQuat = new THREE.Quaternion();
        (slopeNode ?? reelsNode).getWorldQuaternion(worldQuat);
        const slopeEuler = new THREE.Euler().setFromQuaternion(worldQuat, 'XYZ');

        const spokeMat = new THREE.MeshStandardMaterial({
          color: 0x1b1c1f,
          roughness: 0.55,
          metalness: 0.1,
        });
        const hubMat = Array.isArray(reelsNode.material)
          ? reelsNode.material[0]
          : reelsNode.material;

        // Hide the static merged FourTrack_CassetteReels mesh and replace with
        // individually spinning hubs inside reelLeft / reelRight aligned to the deck slope.
        reelsNode.visible = false;

        const pairs: Array<[THREE.Group, THREE.Box3]> = [
          [reelLeft, leftBox],
          [reelRight, rightBox],
        ];
        for (const [reelGroup, subBox] of pairs) {
          if (subBox.isEmpty()) continue;
          const localCenter = new THREE.Vector3();
          const localSize = new THREE.Vector3();
          subBox.getCenter(localCenter);
          subBox.getSize(localSize);

          const groupCenter = localCenter.clone().applyMatrix4(reelsNode.matrixWorld);
          const savedRotZ = reelGroup.rotation.z;
          reelGroup.position.copy(groupCenter);
          reelGroup.rotation.order = 'XYZ';
          reelGroup.rotation.set(-Math.PI / 2 + slopeEuler.x, 0, savedRotZ);

          const radius = Math.max(localSize.x, localSize.z) * 0.5 * worldScale.x;
          const height = Math.max(localSize.y * worldScale.y, 0.002);

          const glbReelHub = new THREE.Group();
          glbReelHub.name = `${reelGroup.name}GlbHub`;

          if (hubMat) {
            const hubMesh = new THREE.Mesh(
              new THREE.CylinderGeometry(radius, radius, height, 18),
              hubMat,
            );
            hubMesh.rotation.x = Math.PI / 2;
            hubMesh.castShadow = true;
            hubMesh.receiveShadow = true;
            glbReelHub.add(hubMesh);
          }

          // Subtle 3-spoke dark cassette teeth flush on the top face for legible rotation
          const topZ = height * 0.5 - 0.0001;
          for (let s = 0; s < 3; s++) {
            const spoke = new THREE.Mesh(
              new THREE.BoxGeometry(radius * 1.65, radius * 0.24, 0.0003),
              spokeMat,
            );
            spoke.position.z = topZ;
            spoke.rotation.z = (s / 3) * Math.PI;
            glbReelHub.add(spoke);
          }

          reelGroup.add(glbReelHub);
        }
      }
    }

    fallbackGroup.visible = false;
    for (const fb of fallbackReels) {
      fb.visible = false;
    }
    group.add(glbDeck);
  });

  return group;
}

/**
 * Overhead string with hanging red-lit polaroid prints & wooden clothespins.
 * String anchored between x = -1.35 and +1.35 at y = 0; prints hang below.
 */
export function createDarkroomPhotoLine(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'DarkroomPhotoLine';

  const cordCurve = new THREE.QuadraticBezierCurve3(
    new THREE.Vector3(-1.35, 0, 0),
    new THREE.Vector3(0, -0.14, 0),
    new THREE.Vector3(1.35, 0, 0)
  );
  const cord = new THREE.Mesh(
    new THREE.TubeGeometry(cordCurve, 24, 0.004, 6, false),
    new THREE.MeshStandardMaterial({ color: 0x3b332d, roughness: 0.9 })
  );
  group.add(cord);

  const pinMat = new THREE.MeshStandardMaterial({ color: 0xa67c52, roughness: 0.8 });
  const borderMat = new THREE.MeshStandardMaterial({ color: 0xdfd3d0, roughness: 0.72 });

  const photoSeeds = [0.14, 0.29, 0.44, 0.58, 0.72, 0.86];
  for (let i = 0; i < photoSeeds.length; i++) {
    const t = photoSeeds[i];
    const p = cordCurve.getPoint(t);

    const hanger = new THREE.Group();
    hanger.position.copy(p);
    hanger.rotation.z = ((i % 2 === 0 ? 1 : -1) * 0.06);
    hanger.rotation.y = (i - 2.5) * 0.05;
    group.add(hanger);

    // Clothespin
    const pin = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.055, 0.018), pinMat);
    pin.position.y = -0.005;
    hanger.add(pin);

    // Polaroid card
    const card = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.004), borderMat);
    card.position.y = -0.135;
    hanger.add(card);

    const photoTex = makeCanvasTexture(128, 128, (ctx, w, h) => {
      ctx.fillStyle = '#2d090b';
      ctx.fillRect(0, 0, w, h);
      // Red-lit darkroom silhouette motif
      ctx.fillStyle = '#75181c';
      ctx.fillRect(0, 74, w, 54);
      ctx.fillStyle = '#c93438';
      ctx.beginPath();
      ctx.arc(36 + (i % 3) * 24, 48, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#170405';
      ctx.fillRect(20 + (i % 2) * 44, 46, 26, 62);
    });
    const photoMat = photoTex
      ? new THREE.MeshStandardMaterial({ map: photoTex, roughness: 0.45 })
      : new THREE.MeshStandardMaterial({ color: 0x5c1418, roughness: 0.45 });

    const printFace = new THREE.Mesh(new THREE.PlaneGeometry(0.15, 0.145), photoMat);
    printFace.position.set(0, -0.122, 0.003);
    hanger.add(printFace);
  }

  enableShadows(group);
  return group;
}

/**
 * Floating obsidian/amber framed glass memory monolith for Act 5.
 */
export function createMemoryMonolith(color: number): THREE.Group {
  const group = new THREE.Group();
  group.name = 'MemoryMonolith';

  const tintColor = new THREE.Color(color);
  const obsidianMat = new THREE.MeshPhysicalMaterial({
    color: 0x111218,
    roughness: 0.18,
    metalness: 0.65,
    clearcoat: 0.85,
  });
  const glassCoreMat = new THREE.MeshPhysicalMaterial({
    color: tintColor,
    emissive: tintColor,
    emissiveIntensity: 0.55,
    transparent: true,
    opacity: 0.62,
    roughness: 0.1,
    metalness: 0.15,
    transmission: 0.2,
    side: THREE.DoubleSide,
  });
  const glyphMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: tintColor,
    emissiveIntensity: 1.8,
    roughness: 0.2,
  });

  // Elevated monolith frame (floating above y = 0)
  const monolithBody = new THREE.Group();
  monolithBody.position.y = 1.55;
  group.add(monolithBody);

  // Outer obsidian frame bars
  for (const side of [-1, 1]) {
    const vBar = new THREE.Mesh(new THREE.BoxGeometry(0.1, 2.24, 0.16), obsidianMat);
    vBar.position.x = side * 0.56;
    monolithBody.add(vBar);

    const hBar = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.1, 0.16), obsidianMat);
    hBar.position.y = side * 1.07;
    monolithBody.add(hBar);
  }

  // Glowing translucent stained glass slab
  const glassSlab = new THREE.Mesh(new THREE.BoxGeometry(1.02, 2.04, 0.06), glassCoreMat);
  monolithBody.add(glassSlab);

  // Inner suspended memory ring glyph
  const memoryRing = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 10, 32), glyphMat);
  monolithBody.add(memoryRing);

  const memorySpindle = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 16), obsidianMat);
  memorySpindle.rotation.x = Math.PI / 2;
  monolithBody.add(memorySpindle);

  // Subtle orbiting obsidian shard accents
  for (const [sx, sy, sz, rot] of [
    [-0.78, 0.45, 0.14, 0.4],
    [0.76, -0.35, -0.12, -0.5],
    [0.08, -1.28, 0.05, 0.2],
  ] as [number, number, number, number][]) {
    const shard = new THREE.Mesh(new THREE.OctahedronGeometry(0.085, 0), obsidianMat);
    shard.scale.set(0.6, 1.6, 0.5);
    shard.position.set(sx, sy, sz);
    shard.rotation.z = rot;
    monolithBody.add(shard);
  }

  const monoLight = new THREE.PointLight(tintColor, 1.6, 5.5, 1.6);
  monoLight.position.set(0, 1.55, 0.25);
  group.add(monoLight);

  enableShadows(group);
  return group;
}

/**
 * Reusable wooden seat / amp crate grounded at y = 0.
 */
export function createBenchOrCrate(width = 1.2, depth = 0.5, height = 0.48): THREE.Group {
  const group = new THREE.Group();
  group.name = 'BenchOrCrate';

  const plankMat = new THREE.MeshStandardMaterial({ color: 0x7a5637, roughness: 0.84 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x593d26, roughness: 0.88 });
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x26282c, roughness: 0.55, metalness: 0.65 });

  // Corner vertical legs/posts
  const postW = Math.min(0.07, width * 0.12, depth * 0.18);
  const hw = width * 0.5 - postW * 0.5;
  const hd = depth * 0.5 - postW * 0.5;
  for (const [px, pz] of [
    [-hw, -hd],
    [hw, -hd],
    [-hw, hd],
    [hw, hd],
  ] as [number, number][]) {
    const post = new THREE.Mesh(new THREE.BoxGeometry(postW, height - 0.03, postW), frameMat);
    post.position.set(px, (height - 0.03) * 0.5, pz);
    group.add(post);

    // Metal corner bracket at top
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(postW + 0.012, 0.045, postW + 0.012), ironMat);
    bracket.position.set(px, height - 0.045, pz);
    group.add(bracket);
  }

  // Top planks with realistic slat gaps
  const plankCount = Math.max(2, Math.round(depth / 0.16));
  const plankDepth = (depth - (plankCount - 1) * 0.012) / plankCount;
  for (let i = 0; i < plankCount; i++) {
    const z = -depth * 0.5 + plankDepth * 0.5 + i * (plankDepth + 0.012);
    const plank = new THREE.Mesh(new THREE.BoxGeometry(width, 0.032, plankDepth), plankMat);
    plank.position.set(0, height - 0.016, z);
    group.add(plank);
  }

  // Side horizontal bracing slats
  const sideRailH = Math.min(0.08, height * 0.22);
  for (const side of [-1, 1]) {
    const fbRail = new THREE.Mesh(new THREE.BoxGeometry(width - 0.01, sideRailH, 0.02), frameMat);
    fbRail.position.set(0, height * 0.45, side * (depth * 0.5 - 0.015));
    group.add(fbRail);

    const lrRail = new THREE.Mesh(new THREE.BoxGeometry(0.02, sideRailH, depth - 0.01), frameMat);
    lrRail.position.set(side * (width * 0.5 - 0.015), height * 0.45, 0);
    group.add(lrRail);
  }

  enableShadows(group);
  return group;
}
