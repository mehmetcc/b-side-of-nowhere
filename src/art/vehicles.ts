import * as THREE from 'three';
import { loadRawGlb } from './modelLoader';

function cloneGlbNormalized(
  template: THREE.Group,
  opts: { targetLength: number; rotationY: number },
): { model: THREE.Group; bounds: THREE.Box3 } {
  const wrapper = new THREE.Group();
  const instance = template.clone(true);
  instance.rotation.y = opts.rotationY;
  wrapper.add(instance);
  wrapper.updateMatrixWorld(true);

  const bounds = new THREE.Box3().setFromObject(wrapper);
  if (!bounds.isEmpty()) {
    const size = new THREE.Vector3();
    bounds.getSize(size);
    const lengthAxis = Math.max(size.z, 1e-5);
    const scaleFactor = opts.targetLength / lengthAxis;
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
    wrapper.updateMatrixWorld(true);
    bounds.setFromObject(wrapper);
  }

  return { model: wrapper, bounds };
}

function makeContactShadowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 256, 256);
  const grad = ctx.createRadialGradient(128, 128, 18, 128, 128, 124);
  grad.addColorStop(0, 'rgba(6, 7, 10, 0.72)');
  grad.addColorStop(0.55, 'rgba(6, 7, 10, 0.42)');
  grad.addColorStop(0.85, 'rgba(6, 7, 10, 0.12)');
  grad.addColorStop(1, 'rgba(6, 7, 10, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeHeadlightGlowTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255, 245, 210, 1)');
  grad.addColorStop(0.35, 'rgba(255, 216, 138, 0.55)');
  grad.addColorStop(0.75, 'rgba(255, 194, 102, 0.14)');
  grad.addColorStop(1, 'rgba(255, 194, 102, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createGroundedContactShadow(width: number, length: number): THREE.Mesh | null {
  const tex = makeContactShadowTexture();
  if (!tex) return null;
  const plane = new THREE.Mesh(
    new THREE.PlaneGeometry(width, length),
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    }),
  );
  plane.name = 'VehicleContactShadow';
  plane.rotation.x = -Math.PI / 2;
  plane.position.y = 0.012;
  return plane;
}

function makePlateTexture(text: string, bgHex: string, fgHex: string, subText?: string): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Outer stamped border
  ctx.strokeStyle = fgHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, canvas.width - 16, canvas.height - 16);

  if (subText) {
    ctx.fillStyle = fgHex;
    ctx.font = 'bold 20px monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(subText, canvas.width / 2, 28);
  }

  ctx.fillStyle = fgHex;
  ctx.font = 'bold 54px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, subText ? 76 : 66);

  // Subtle coastal wear
  ctx.fillStyle = 'rgba(110, 82, 54, 0.14)';
  ctx.fillRect(0, 0, canvas.width, 14);
  ctx.fillRect(0, canvas.height - 12, canvas.width, 12);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function makeDashboardTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#1d1e22';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  // Brushed chrome cluster backing
  ctx.fillStyle = '#5a5f66';
  ctx.fillRect(24, 18, 220, 92);
  ctx.strokeStyle = '#cfd6de';
  ctx.lineWidth = 4;
  ctx.strokeRect(24, 18, 220, 92);

  // Three circular vintage dials
  const dialX = [66, 134, 202];
  for (let i = 0; i < dialX.length; i++) {
    const cx = dialX[i];
    const cy = 64;
    const r = i === 1 ? 30 : 22;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fillStyle = '#111417';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#d6dce2';
    ctx.stroke();

    // Warm backlit tick marks & needle
    ctx.strokeStyle = '#f2c97d';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(-2.1 + i * 0.7) * (r - 5), cy + Math.sin(-2.1 + i * 0.7) * (r - 5));
    ctx.stroke();
  }

  // Vintage AM radio faceplate
  ctx.fillStyle = '#2c2f34';
  ctx.fillRect(272, 34, 110, 58);
  ctx.strokeStyle = '#c5ccd4';
  ctx.lineWidth = 2;
  ctx.strokeRect(272, 34, 110, 58);
  ctx.fillStyle = '#e7bd6d';
  ctx.fillRect(284, 46, 86, 16);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

function createClassicWheel(
  radius: number,
  width: number,
  rimColor: number,
  whitewall: boolean,
  hubcapColor = 0xe8eef3
): THREE.Group {
  const wheel = new THREE.Group();
  wheel.name = 'wheel';

  const tireMat = new THREE.MeshStandardMaterial({
    color: 0x1a1a1d,
    roughness: 0.88,
    metalness: 0.06,
  });
  const rimMat = new THREE.MeshStandardMaterial({
    color: rimColor,
    roughness: 0.38,
    metalness: 0.45,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: hubcapColor,
    roughness: 0.16,
    metalness: 0.9,
  });

  // Main tire barrel
  const tireGeo = new THREE.CylinderGeometry(radius, radius, width, 28);
  tireGeo.rotateZ(Math.PI / 2);
  const tire = new THREE.Mesh(tireGeo, tireMat);
  tire.castShadow = true;
  tire.receiveShadow = true;
  wheel.add(tire);

  // Rounded outer tread shoulder torus
  const treadGeo = new THREE.TorusGeometry(radius - 0.035, 0.042, 10, 28);
  treadGeo.rotateY(Math.PI / 2);
  const tread = new THREE.Mesh(treadGeo, tireMat);
  wheel.add(tread);

  // Sidewall discs (both sides)
  for (const side of [-1, 1]) {
    const rimGeo = new THREE.CylinderGeometry(radius * 0.62, radius * 0.62, 0.014, 24);
    rimGeo.rotateZ(Math.PI / 2);
    const rim = new THREE.Mesh(rimGeo, rimMat);
    rim.position.x = side * (width * 0.5 + 0.002);
    wheel.add(rim);

    if (whitewall) {
      const wwMat = new THREE.MeshStandardMaterial({
        color: 0xf2ede2,
        roughness: 0.55,
        metalness: 0.02,
      });
      const wwGeo = new THREE.RingGeometry(radius * 0.61, radius * 0.82, 28);
      wwGeo.rotateY(side > 0 ? Math.PI / 2 : -Math.PI / 2);
      const ww = new THREE.Mesh(wwGeo, wwMat);
      ww.position.x = side * (width * 0.5 + 0.006);
      wheel.add(ww);
    }

    // Domed chrome hubcap
    const capGeo = new THREE.SphereGeometry(radius * 0.42, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.48);
    capGeo.rotateZ(side > 0 ? -Math.PI / 2 : Math.PI / 2);
    capGeo.scale(0.32, 1, 1);
    const cap = new THREE.Mesh(capGeo, chromeMat);
    cap.position.x = side * (width * 0.5 + 0.008);
    wheel.add(cap);
  }

  return wheel;
}

function enableShadows(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = obj.material;
      const isTransparent = !Array.isArray(mat) && mat?.transparent === true;
      obj.castShadow = !isTransparent;
      obj.receiveShadow = true;
    }
  });
}

function createMirroredMeshX(source: THREE.Mesh): THREE.Mesh {
  const geo = source.geometry.clone();
  const pos = geo.getAttribute('position');
  if (pos) {
    for (let i = 0; i < pos.count; i++) {
      pos.setX(i, -pos.getX(i));
    }
    pos.needsUpdate = true;
  }
  const norm = geo.getAttribute('normal');
  if (norm) {
    for (let i = 0; i < norm.count; i++) {
      norm.setX(i, -norm.getX(i));
    }
    norm.needsUpdate = true;
  }
  const index = geo.getIndex();
  if (index) {
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1);
      const c = index.getX(i + 2);
      index.setX(i + 1, c);
      index.setX(i + 2, b);
    }
    index.needsUpdate = true;
  } else if (pos) {
    for (const attrName of Object.keys(geo.attributes)) {
      const attr = geo.getAttribute(attrName);
      const itemSize = attr.itemSize;
      const arr = attr.array as Float32Array;
      for (let i = 0; i < attr.count; i += 3) {
        for (let k = 0; k < itemSize; k++) {
          const idx1 = (i + 1) * itemSize + k;
          const idx2 = (i + 2) * itemSize + k;
          const tmp = arr[idx1];
          arr[idx1] = arr[idx2];
          arr[idx2] = tmp;
        }
      }
      attr.needsUpdate = true;
    }
  }
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mirrored = new THREE.Mesh(geo, source.material);
  mirrored.name = `${source.name}_Mirrored`;
  mirrored.position.copy(source.position);
  mirrored.quaternion.copy(source.quaternion);
  mirrored.scale.copy(source.scale);
  return mirrored;
}

function enhanceVehicleInstanceMaterials(root: THREE.Object3D): void {
  root.traverse((node) => {
    if (!(node instanceof THREE.Mesh)) return;
    // Clone geometry & material per instance so scene.dispose() never mutates cached templates
    node.geometry = node.geometry.clone();
    const enhanceMaterial = (mat: THREE.Material): THREE.Material => {
      const cloned = mat.clone();
      if (cloned instanceof THREE.MeshStandardMaterial) {
        const isMetallicOrGloss =
          cloned.metalness > 0.65 ||
          cloned.name.includes('Paint') ||
          cloned.name.includes('Teal') ||
          cloned.name.includes('Cream') ||
          cloned.name.includes('Chrome') ||
          cloned.name.includes('Glass');
        cloned.envMapIntensity = isMetallicOrGloss ? 1.3 : 1.15;
      }
      return cloned;
    };

    node.material = Array.isArray(node.material)
      ? node.material.map(enhanceMaterial)
      : enhanceMaterial(node.material);
  });
}

interface VehicleDisposeTracker {
  isDisposed: () => boolean;
  cleanup: () => void;
}

function attachVehicleDisposeTracker(
  group: THREE.Group,
  fallbackGroup: THREE.Group,
): VehicleDisposeTracker {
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

function buildMercuryCometFallback(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'MercuryCometFallback';

  const paintMat = new THREE.MeshPhysicalMaterial({
    color: 0xb92322,
    roughness: 0.26,
    metalness: 0.34,
    clearcoat: 0.72,
    clearcoatRoughness: 0.18,
  });
  const darkTrimMat = new THREE.MeshStandardMaterial({
    color: 0x1b1c20,
    roughness: 0.84,
    metalness: 0.14,
  });
  const chromeMat = new THREE.MeshStandardMaterial({
    color: 0xe6edf2,
    roughness: 0.13,
    metalness: 0.93,
  });
  const tanLeatherMat = new THREE.MeshStandardMaterial({
    color: 0xc99c6b,
    roughness: 0.72,
    metalness: 0.04,
  });
  const tanStitchMat = new THREE.MeshStandardMaterial({
    color: 0xb38454,
    roughness: 0.78,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x9fc6d8,
    transparent: true,
    opacity: 0.36,
    roughness: 0.08,
    metalness: 0.18,
    side: THREE.DoubleSide,
  });
  const headlightMat = new THREE.MeshStandardMaterial({
    color: 0xfff3d1,
    emissive: 0xffd07b,
    emissiveIntensity: 0.85,
    roughness: 0.18,
  });
  const taillightMat = new THREE.MeshStandardMaterial({
    color: 0xc91418,
    emissive: 0x8f0b0e,
    emissiveIntensity: 0.65,
    roughness: 0.25,
  });

  // Undercarriage & recessed wheel wells
  const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.16, 4.18), darkTrimMat);
  chassis.position.set(0, 0.26, 0);
  group.add(chassis);

  // Side flank panels (left & right) forming the sculpted 1963 Comet profile
  const flankShape = new THREE.Shape();
  flankShape.moveTo(-2.14, 0.32);
  flankShape.lineTo(2.14, 0.32);
  flankShape.lineTo(2.18, 0.78);
  flankShape.lineTo(1.96, 0.86);
  flankShape.lineTo(0.68, 0.89); // Cowl
  flankShape.lineTo(0.62, 0.82); // Open door dip
  flankShape.lineTo(-0.62, 0.82);
  flankShape.lineTo(-0.74, 0.9); // Rear deck beltline
  flankShape.lineTo(-2.08, 0.93); // Subtle 63 Comet tailfin rise
  flankShape.lineTo(-2.16, 0.84);
  flankShape.closePath();

  const flankGeo = new THREE.ExtrudeGeometry(flankShape, {
    depth: 0.14,
    bevelEnabled: true,
    bevelThickness: 0.03,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  flankGeo.rotateY(Math.PI / 2);

  for (const side of [-1, 1]) {
    const flank = new THREE.Mesh(flankGeo, paintMat);
    flank.position.x = side > 0 ? 0.71 : -0.85;
    group.add(flank);

    // Chrome side spear molding along upper flank
    const spear = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.028, 4.12), chromeMat);
    spear.position.set(side * 0.88, 0.68, 0.01);
    group.add(spear);

    // Rocker panel chrome sill
    const rocker = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.04, 1.92), chromeMat);
    rocker.position.set(side * 0.875, 0.34, 0.04);
    group.add(rocker);

    // Chrome door handle
    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.025, 0.14), chromeMat);
    handle.position.set(side * 0.89, 0.75, -0.22);
    group.add(handle);
  }

  // Front cowl & sculpted hood
  const hoodBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.5, 1.54), paintMat);
  hoodBase.position.set(0, 0.58, 1.38);
  group.add(hoodBase);

  // Sculpted raised center hood dome
  const hoodDome = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.06, 1.46), paintMat);
  hoodDome.position.set(0, 0.85, 1.38);
  hoodDome.rotation.x = 0.025;
  group.add(hoodDome);

  // Chrome hood ornament spear
  const hoodSpear = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.025, 0.52), chromeMat);
  hoodSpear.position.set(0, 0.89, 1.82);
  group.add(hoodSpear);

  // Rear trunk decklid & tail fascia
  const trunkBase = new THREE.Mesh(new THREE.BoxGeometry(1.48, 0.52, 1.42), paintMat);
  trunkBase.position.set(0, 0.59, -1.42);
  group.add(trunkBase);

  const trunkLid = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.045, 1.24), paintMat);
  trunkLid.position.set(0, 0.865, -1.44);
  group.add(trunkLid);

  // Front grille housing + horizontal slats
  const grilleRecess = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.24, 0.06), darkTrimMat);
  grilleRecess.position.set(0, 0.61, 2.14);
  group.add(grilleRecess);

  const grilleFrame = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.27, 0.035), chromeMat);
  grilleFrame.position.set(0, 0.61, 2.13);
  group.add(grilleFrame);

  for (let i = -2; i <= 2; i++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.016, 0.045), chromeMat);
    slat.position.set(0, 0.61 + i * 0.042, 2.165);
    group.add(slat);
  }
  const grilleEmblem = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.04, 16), chromeMat);
  grilleEmblem.rotation.x = Math.PI / 2;
  grilleEmblem.position.set(0, 0.61, 2.18);
  group.add(grilleEmblem);

  // Quad round headlights (classic 1963 Mercury Comet signature)
  const headlightOffsets = [-0.73, -0.57, 0.57, 0.73];
  for (const hx of headlightOffsets) {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.066, 0.014, 10, 20), chromeMat);
    bezel.position.set(hx, 0.65, 2.165);
    group.add(bezel);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.058, 0.025, 18), headlightMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(hx, 0.65, 2.158);
    group.add(lens);
  }

  // Front amber turn signals
  const amberMat = new THREE.MeshStandardMaterial({
    color: 0xe89225,
    emissive: 0xb05a0c,
    emissiveIntensity: 0.45,
    roughness: 0.3,
  });
  for (const side of [-1, 1]) {
    const blinker = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.04, 0.04), amberMat);
    blinker.position.set(side * 0.65, 0.5, 2.17);
    group.add(blinker);
  }

  // Rear chrome panel & 4 Comet round taillights
  const rearChromePanel = new THREE.Mesh(new THREE.BoxGeometry(1.54, 0.17, 0.04), chromeMat);
  rearChromePanel.position.set(0, 0.71, -2.14);
  group.add(rearChromePanel);

  for (const tx of [-0.69, -0.53, 0.53, 0.69]) {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.013, 10, 18), chromeMat);
    bezel.position.set(tx, 0.71, -2.165);
    group.add(bezel);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.025, 16), taillightMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(tx, 0.71, -2.158);
    group.add(lens);
  }

  // Front & Rear Chrome Bumpers with wrap-around ends & overriders
  for (const end of [-1, 1]) {
    const bz = end * 2.23;
    const mainBar = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.11, 0.1), chromeMat);
    mainBar.position.set(0, 0.36, bz);
    group.add(mainBar);

    for (const side of [-1, 1]) {
      const wrap = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.1, 0.22), chromeMat);
      wrap.position.set(side * 0.89, 0.36, bz - end * 0.11);
      group.add(wrap);

      const overrider = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.17, 0.08), chromeMat);
      overrider.position.set(side * 0.46, 0.38, bz + end * 0.02);
      group.add(overrider);
    }
  }

  // License plates: PNH-196
  const plateTex = makePlateTexture('PNH-196', '#efe7cf', '#1b2d4f', '63 COASTAL');
  const plateMat = plateTex
    ? new THREE.MeshStandardMaterial({ map: plateTex, roughness: 0.45, metalness: 0.15 })
    : new THREE.MeshStandardMaterial({ color: 0xefe7cf, roughness: 0.45 });

  const frontPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.018), plateMat);
  frontPlate.name = 'licensePlateFront';
  frontPlate.position.set(0, 0.34, 2.29);
  group.add(frontPlate);

  const rearPlate = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.018), plateMat);
  rearPlate.name = 'licensePlateRear';
  rearPlate.position.set(0, 0.51, -2.15);
  group.add(rearPlate);

  // Open convertible cabin interior
  const interior = new THREE.Group();
  interior.name = 'interior';
  group.add(interior);

  const floorPan = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.05, 1.38), darkTrimMat);
  floorPan.position.set(0, 0.36, -0.02);
  interior.add(floorPan);

  const transTunnel = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 1.34), darkTrimMat);
  transTunnel.position.set(0, 0.42, -0.02);
  interior.add(transTunnel);

  // Inner door cards + armrests
  for (const side of [-1, 1]) {
    const doorCard = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 1.3), tanStitchMat);
    doorCard.position.set(side * 0.69, 0.59, -0.02);
    interior.add(doorCard);

    const armrest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.05, 0.42), tanLeatherMat);
    armrest.position.set(side * 0.66, 0.61, 0.04);
    interior.add(armrest);
  }

  // Front split bench seat
  const frontCushion = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.14, 0.52), tanLeatherMat);
  frontCushion.position.set(0, 0.46, 0.02);
  interior.add(frontCushion);

  for (const side of [-1, 1]) {
    const frontBack = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.42, 0.14), tanLeatherMat);
    frontBack.position.set(side * 0.33, 0.68, -0.18);
    frontBack.rotation.x = -0.18;
    interior.add(frontBack);

    const chromeTrim = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.025, 0.02), chromeMat);
    chromeTrim.position.set(side * 0.33, 0.87, -0.22);
    interior.add(chromeTrim);
  }

  // Rear bench seat
  const rearCushion = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.14, 0.46), tanLeatherMat);
  rearCushion.position.set(0, 0.46, -0.48);
  interior.add(rearCushion);

  const rearBack = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.38, 0.13), tanLeatherMat);
  rearBack.position.set(0, 0.67, -0.66);
  rearBack.rotation.x = -0.2;
  interior.add(rearBack);

  // Folded convertible top boot behind rear seat
  const softTopBoot = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.13, 0.24), tanStitchMat);
  softTopBoot.position.set(0, 0.91, -0.78);
  interior.add(softTopBoot);

  // Dashboard
  const dashBody = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.28, 0.26), paintMat);
  dashBody.position.set(0, 0.72, 0.54);
  interior.add(dashBody);

  const dashPad = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.07, 0.3), darkTrimMat);
  dashPad.position.set(0, 0.87, 0.54);
  interior.add(dashPad);

  const dashTex = makeDashboardTexture();
  const dashFaceMat = dashTex
    ? new THREE.MeshStandardMaterial({ map: dashTex, roughness: 0.4, metalness: 0.2 })
    : darkTrimMat;
  const dashFace = new THREE.Mesh(new THREE.PlaneGeometry(1.32, 0.22), dashFaceMat);
  dashFace.position.set(0, 0.74, 0.408);
  dashFace.rotation.y = Math.PI;
  interior.add(dashFace);

  // Steering column & classic 2-spoke steering wheel (left-hand drive: +X in +Z forward view = driver side)
  const steeringAssembly = new THREE.Group();
  steeringAssembly.position.set(0.37, 0.76, 0.41);
  steeringAssembly.rotation.x = -0.45;
  interior.add(steeringAssembly);

  const column = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.28, 12), chromeMat);
  column.rotation.x = Math.PI / 2;
  column.position.z = -0.11;
  steeringAssembly.add(column);

  const wheelRim = new THREE.Mesh(new THREE.TorusGeometry(0.175, 0.015, 10, 28), darkTrimMat);
  wheelRim.position.z = -0.24;
  steeringAssembly.add(wheelRim);

  const hornRing = new THREE.Mesh(new THREE.TorusGeometry(0.12, 0.008, 8, 22), chromeMat);
  hornRing.position.z = -0.235;
  steeringAssembly.add(hornRing);

  const spokeBar = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.02, 0.014), chromeMat);
  spokeBar.position.z = -0.24;
  steeringAssembly.add(spokeBar);

  const hornCap = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.025, 16), chromeMat);
  hornCap.rotation.x = Math.PI / 2;
  hornCap.position.z = -0.24;
  steeringAssembly.add(hornCap);

  // Angled chrome-framed windshield
  const windshield = new THREE.Group();
  windshield.name = 'windshield';
  windshield.position.set(0, 0.88, 0.62);
  windshield.rotation.x = -0.58;
  group.add(windshield);

  const glassPane = new THREE.Mesh(new THREE.PlaneGeometry(1.34, 0.46), glassMat);
  glassPane.position.set(0, 0.24, 0);
  windshield.add(glassPane);

  const topHeader = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.04, 0.04), chromeMat);
  topHeader.position.set(0, 0.48, 0);
  windshield.add(topHeader);

  const bottomFrame = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.035, 0.04), chromeMat);
  bottomFrame.position.set(0, 0.01, 0);
  windshield.add(bottomFrame);

  for (const side of [-1, 1]) {
    const aPillar = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.5, 0.045), chromeMat);
    aPillar.position.set(side * 0.68, 0.24, 0);
    aPillar.rotation.z = side * 0.06;
    windshield.add(aPillar);

    // Side mirror on driver/passenger cowl
    const mirrorStem = new THREE.Mesh(new THREE.CylinderGeometry(0.01, 0.012, 0.09, 8), chromeMat);
    mirrorStem.position.set(side * 0.8, 0.92, 0.56);
    group.add(mirrorStem);
    const mirrorHead = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.05, 0.03, 14), chromeMat);
    mirrorHead.rotation.x = Math.PI / 2;
    mirrorHead.position.set(side * 0.82, 0.97, 0.54);
    group.add(mirrorHead);
  }

  // Interior rearview mirror
  const interiorMirror = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.045, 0.025), chromeMat);
  interiorMirror.position.set(0, 0.41, -0.04);
  windshield.add(interiorMirror);

  // 4 Whitewall Tires with Chrome Hubcaps (touching y = 0)
  const wheelRadius = 0.31;
  const wheelWidth = 0.2;
  const wheelCoords: [number, number][] = [
    [0.77, 1.36],
    [-0.77, 1.36],
    [0.77, -1.24],
    [-0.77, -1.24],
  ];
  for (const [wx, wz] of wheelCoords) {
    const wheel = createClassicWheel(wheelRadius, wheelWidth, 0xb92322, true);
    wheel.position.set(wx, wheelRadius, wz);
    group.add(wheel);
  }

  enableShadows(group);
  return group;
}

/**
 * Peyton's iconic 1963 red Mercury Comet convertible.
 * Faces +Z, rests cleanly on y = 0.
 */
export function createMercuryComet(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'MercuryComet1963';

  const fallbackGroup = buildMercuryCometFallback();
  group.add(fallbackGroup);

  const contactShadow = createGroundedContactShadow(2.25, 4.65);
  if (contactShadow) {
    group.add(contactShadow);
  }

  // Warm headlight spot + soft additive halos (repositioned cleanly to GLB nose on load)
  const headlightGroup = new THREE.Group();
  headlightGroup.name = 'MercuryCometHeadlights';
  group.add(headlightGroup);

  const headBeam = new THREE.SpotLight(0xffd896, 1.25, 10, Math.PI * 0.26, 0.65, 1.5);
  headBeam.position.set(0, 0.64, 2.12);
  const headTarget = new THREE.Object3D();
  headTarget.position.set(0, 0.2, 7.5);
  headlightGroup.add(headTarget);
  headBeam.target = headTarget;
  headlightGroup.add(headBeam);

  const glowTex = makeHeadlightGlowTexture();
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffe2a8,
    map: glowTex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });
  const lensMat = new THREE.MeshStandardMaterial({
    color: 0xfff5d8,
    emissive: 0xffd07a,
    emissiveIntensity: 1.35,
    roughness: 0.18,
  });

  const headlightNodes: Array<{ side: number; lens: THREE.Mesh; halo: THREE.Mesh }> = [];
  for (const side of [-1, 1]) {
    const lens = new THREE.Mesh(new THREE.CircleGeometry(0.062, 16), lensMat);
    lens.position.set(side * 0.62, 0.64, 2.14);
    headlightGroup.add(lens);

    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.42), haloMat);
    halo.position.set(side * 0.62, 0.64, 2.16);
    headlightGroup.add(halo);
    headlightNodes.push({ side, lens, halo });
  }

  const disposeTracker = attachVehicleDisposeTracker(group, fallbackGroup);

  void loadRawGlb('./models/car_mercury_comet.glb').then((asset) => {
    const isDisposed = disposeTracker.isDisposed();
    disposeTracker.cleanup();
    if (isDisposed || !asset) return;

    // car_mercury_comet.glb has unapplied X-mirror modifiers on symmetrical body/trim nodes;
    // mirror those +X half-meshes onto -X before normalizing bounds so the full car renders.
    const template = asset.scene.clone(true);
    const cometMirrorNodeNames = new Set([
      'CometBodyShell',
      'CometChromeDetails',
      'CometDoorSeams',
      'CometFrontBumper',
      'CometFrontGrille',
      'CometPillars',
      'CometQuadHeadlights',
      'CometRearBumper',
      'CometRoofCap',
      'CometTintedGlass',
      'CometTripleTaillights',
      'CometWheelWellLiners',
      'CometWindowChromeTrim',
    ]);
    const toMirror: THREE.Mesh[] = [];
    template.traverse((obj) => {
      if (obj instanceof THREE.Mesh && cometMirrorNodeNames.has(obj.name)) {
        toMirror.push(obj);
      }
    });
    for (const mesh of toMirror) {
      if (mesh.parent) {
        mesh.parent.add(createMirroredMeshX(mesh));
      }
    }

    const { model, bounds } = cloneGlbNormalized(template, {
      targetLength: 4.48,
      rotationY: 0,
    });

    enhanceVehicleInstanceMaterials(model);
    enableShadows(model);

    if (!bounds.isEmpty()) {
      const size = new THREE.Vector3();
      bounds.getSize(size);
      const frontZ = bounds.max.z - 0.14;
      const headY = bounds.min.y + size.y * 0.485;
      const headX = size.x * 0.343;
      headBeam.position.set(0, headY, frontZ + 0.04);
      for (const entry of headlightNodes) {
        entry.lens.position.set(entry.side * headX, headY, frontZ);
        entry.halo.position.set(entry.side * headX, headY, frontZ + 0.03);
      }
    }

    fallbackGroup.visible = false;
    group.add(model);
  });

  return group;
}

function buildVintageVanFallback(): THREE.Group {
  const group = new THREE.Group();
  group.name = 'VintageVanFallback';

  const tealPaintMat = new THREE.MeshStandardMaterial({
    color: 0x4c7e7a,
    roughness: 0.64,
    metalness: 0.14,
  });
  const creamPaintMat = new THREE.MeshStandardMaterial({
    color: 0xe0d9c6,
    roughness: 0.68,
    metalness: 0.06,
  });
  const weatheredBumperMat = new THREE.MeshStandardMaterial({
    color: 0x898f91,
    roughness: 0.56,
    metalness: 0.52,
  });
  const rustPatchMat = new THREE.MeshStandardMaterial({
    color: 0x73442d,
    roughness: 0.88,
    metalness: 0.12,
  });
  const darkMetalMat = new THREE.MeshStandardMaterial({
    color: 0x222629,
    roughness: 0.72,
    metalness: 0.4,
  });
  const woodSlatMat = new THREE.MeshStandardMaterial({
    color: 0x9b7247,
    roughness: 0.8,
    metalness: 0.04,
  });
  const glassMat = new THREE.MeshPhysicalMaterial({
    color: 0x7aa0a8,
    transparent: true,
    opacity: 0.44,
    roughness: 0.16,
    metalness: 0.16,
  });

  // Undercarriage pan
  const underbody = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.16, 4.02), darkMetalMat);
  underbody.position.set(0, 0.28, 0);
  group.add(underbody);

  // Lower faded teal body shell
  const lowerBody = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.86, 4.18), tealPaintMat);
  lowerBody.position.set(0, 0.76, 0);
  group.add(lowerBody);

  // Rounded front nose lower bulge
  const noseBulge = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.78, 0.16), tealPaintMat);
  noseBulge.position.set(0, 0.75, 2.09);
  group.add(noseBulge);

  // Upper sun-bleached cream cabin + roof
  const upperCab = new THREE.Mesh(new THREE.BoxGeometry(1.68, 0.66, 4.06), creamPaintMat);
  upperCab.position.set(0, 1.51, -0.02);
  group.add(upperCab);

  // Rounded roof cap
  const roofCap = new THREE.Mesh(new THREE.BoxGeometry(1.56, 0.11, 3.88), creamPaintMat);
  roofCap.position.set(0, 1.88, -0.03);
  group.add(roofCap);

  // Cream beltline stripe & iconic front V-chevron trim
  const beltTrim = new THREE.Mesh(new THREE.BoxGeometry(1.74, 0.045, 4.16), creamPaintMat);
  beltTrim.position.set(0, 1.18, 0);
  group.add(beltTrim);

  for (const side of [-1, 1]) {
    const vArm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.045, 0.03), creamPaintMat);
    vArm.position.set(side * 0.39, 0.99, 2.17);
    vArm.rotation.z = side * 0.36;
    group.add(vArm);
  }

  // Front emblem circle
  const emblemRing = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.03, 20), creamPaintMat);
  emblemRing.rotation.x = Math.PI / 2;
  emblemRing.position.set(0, 0.86, 2.18);
  group.add(emblemRing);

  // Subtle weathered coastal rust patches near wheel arches & lower rocker
  const rustSpots: [number, number, number, number, number, number][] = [
    [0.865, 0.42, 0.35, 0.015, 0.09, 0.48],
    [-0.865, 0.44, -0.55, 0.015, 0.08, 0.38],
    [0.62, 0.38, -2.095, 0.32, 0.08, 0.02],
  ];
  for (const [rx, ry, rz, sx, sy, sz] of rustSpots) {
    const rust = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), rustPatchMat);
    rust.position.set(rx, ry, rz);
    group.add(rust);
  }

  // Split front windshield with dark rubber gasket & center mullion
  const wsFrame = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.48, 0.05), darkMetalMat);
  wsFrame.position.set(0, 1.5, 2.02);
  wsFrame.rotation.x = -0.14;
  group.add(wsFrame);

  for (const side of [-1, 1]) {
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.4), glassMat);
    pane.position.set(side * 0.37, 1.5, 2.048);
    pane.rotation.x = -0.14;
    group.add(pane);
  }

  // Side windows (front cab + mid side window; rear panel stays solid coastal teal)
  for (const side of [-1, 1]) {
    // Cab door window
    const cabWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.78), darkMetalMat);
    cabWinFrame.position.set(side * 0.84, 1.51, 1.38);
    group.add(cabWinFrame);

    const cabPane = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.37), glassMat);
    cabPane.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    cabPane.position.set(side * 0.862, 1.51, 1.38);
    group.add(cabPane);

    // Mid passenger/cargo window
    const midWinFrame = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.44, 0.96), darkMetalMat);
    midWinFrame.position.set(side * 0.84, 1.51, 0.28);
    group.add(midWinFrame);

    const midPane = new THREE.Mesh(new THREE.PlaneGeometry(0.88, 0.37), glassMat);
    midPane.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2;
    midPane.position.set(side * 0.862, 1.51, 0.28);
    group.add(midPane);

    // Panel van embossed horizontal ribs along rear flank
    for (let r = 0; r < 2; r++) {
      const rib = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.04, 1.15), tealPaintMat);
      rib.position.set(side * 0.868, 0.78 + r * 0.14, -1.15);
      group.add(rib);
    }

    // Side mirrors
    const mirrorArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.02, 0.02), darkMetalMat);
    mirrorArm.position.set(side * 0.92, 1.34, 1.78);
    group.add(mirrorArm);
    const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.14, 0.09), darkMetalMat);
    mirror.position.set(side * 0.98, 1.38, 1.78);
    group.add(mirror);
  }

  // Rear window + engine cooling louvers
  const rearWinFrame = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.4, 0.04), darkMetalMat);
  rearWinFrame.position.set(0, 1.52, -2.05);
  group.add(rearWinFrame);

  const rearPane = new THREE.Mesh(new THREE.PlaneGeometry(1.02, 0.33), glassMat);
  rearPane.rotation.y = Math.PI;
  rearPane.position.set(0, 1.52, -2.075);
  group.add(rearPane);

  for (let i = 0; i < 4; i++) {
    const louver = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.022, 0.025), darkMetalMat);
    louver.position.set(0, 0.68 + i * 0.075, -2.1);
    group.add(louver);
  }

  // Rear taillights + weathered rear plate
  const vanTailMat = new THREE.MeshStandardMaterial({
    color: 0xc22b20,
    emissive: 0x55100c,
    emissiveIntensity: 0.4,
    roughness: 0.35,
  });
  for (const side of [-1, 1]) {
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.2, 0.04), vanTailMat);
    tail.position.set(side * 0.72, 0.74, -2.1);
    group.add(tail);
  }

  // Weathered front & rear bumpers
  for (const end of [-1, 1]) {
    const bumper = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.13, 0.11), weatheredBumperMat);
    bumper.position.set(0, 0.36, end * 2.18);
    if (end === 1) bumper.rotation.z = 0.015; // slight weathered tilt
    group.add(bumper);

    // Bumper dent/rust accent
    const cornerScuff = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.11, 0.12), rustPatchMat);
    cornerScuff.position.set(end * 0.78, 0.36, end * 2.18);
    group.add(cornerScuff);
  }

  const rearPlateTex = makePlateTexture('917-MAR', '#d9d4c3', '#2e4544', 'PACIFIC');
  const rearPlateMat = rearPlateTex
    ? new THREE.MeshStandardMaterial({ map: rearPlateTex, roughness: 0.6 })
    : weatheredBumperMat;
  const vanPlate = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.15, 0.02), rearPlateMat);
  vanPlate.position.set(0, 0.53, -2.11);
  group.add(vanPlate);

  // Roof rack (tubular frame + wooden slats + rolled canvas gear)
  const rackGroup = new THREE.Group();
  rackGroup.name = 'roofRack';
  group.add(rackGroup);

  const rackY = 1.98;
  for (const side of [-1, 1]) {
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 2.32, 8), weatheredBumperMat);
    rail.rotation.x = Math.PI / 2;
    rail.position.set(side * 0.68, rackY + 0.1, -0.34);
    rackGroup.add(rail);

    for (const fz of [-1.35, -0.55, 0.25, 0.75]) {
      const foot = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.12, 0.04), darkMetalMat);
      foot.position.set(side * 0.68, rackY, fz);
      rackGroup.add(foot);
    }
  }
  for (const rz of [-1.48, 0.8]) {
    const crossRail = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 1.38, 8), weatheredBumperMat);
    crossRail.rotation.z = Math.PI / 2;
    crossRail.position.set(0, rackY + 0.1, rz);
    rackGroup.add(crossRail);
  }
  for (let s = -2; s <= 2; s++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.025, 2.24), woodSlatMat);
    slat.position.set(s * 0.24, rackY + 0.03, -0.34);
    rackGroup.add(slat);
  }

  // Tied-down canvas tarp roll & milk crate on roof rack
  const tarpRoll = new THREE.Mesh(
    new THREE.CylinderGeometry(0.11, 0.11, 1.25, 12),
    new THREE.MeshStandardMaterial({ color: 0xb69f79, roughness: 0.9 })
  );
  tarpRoll.rotation.x = Math.PI / 2;
  tarpRoll.position.set(-0.26, rackY + 0.15, -0.45);
  rackGroup.add(tarpRoll);

  for (const side of [-1, 1]) {
    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.105, 0.018, 10, 20), weatheredBumperMat);
    bezel.position.set(side * 0.56, 0.68, 2.17);
    group.add(bezel);
  }

  // 4 Wheels touching y = 0
  const wheelRadius = 0.31;
  const wheelWidth = 0.21;
  const wheelCoords: [number, number][] = [
    [0.78, 1.32],
    [-0.78, 1.32],
    [0.78, -1.24],
    [-0.78, -1.24],
  ];
  for (const [wx, wz] of wheelCoords) {
    const wheel = createClassicWheel(wheelRadius, wheelWidth, 0xe0d9c6, false, 0xb8c0c4);
    wheel.position.set(wx, wheelRadius, wz);
    group.add(wheel);
  }

  enableShadows(group);
  return group;
}

/**
 * Mara's faded teal coastal car at Pinehaven Pier.
 * Faces +Z, rests cleanly on y = 0, with flickering headlights onto the wet asphalt.
 */
export function createVintageVan(): {
  group: THREE.Group;
  setHeadlightsFlicker: (intensity: number) => void;
} {
  const group = new THREE.Group();
  group.name = 'MaraVintageVan';

  const fallbackGroup = buildVintageVanFallback();
  group.add(fallbackGroup);

  const contactShadow = createGroundedContactShadow(2.3, 4.55);
  if (contactShadow) {
    group.add(contactShadow);
  }

  const headlightLensMat = new THREE.MeshStandardMaterial({
    color: 0xfff0c4,
    emissive: 0xffd078,
    emissiveIntensity: 1.2,
    roughness: 0.2,
  });
  const glowTex = makeHeadlightGlowTexture();
  const haloMat = new THREE.MeshBasicMaterial({
    color: 0xffe09a,
    map: glowTex,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

  // Twin forward SpotLights + glowing lenses so flicker washes across the wet pier asphalt
  const spotLights: THREE.SpotLight[] = [];
  const headlightNodes: Array<{ side: number; lens: THREE.Mesh; halo: THREE.Mesh }> = [];

  for (const side of [-1, 1]) {
    const spot = new THREE.SpotLight(0xffe1a0, 2.2, 16, Math.PI * 0.24, 0.58, 1.35);
    spot.position.set(side * 0.56, 0.64, 2.16);
    const target = new THREE.Object3D();
    target.position.set(side * 0.45, 0.16, 9.2);
    group.add(target);
    spot.target = target;
    group.add(spot);
    spotLights.push(spot);

    const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.088, 0.028, 18), headlightLensMat);
    lens.rotation.x = Math.PI / 2;
    lens.position.set(side * 0.56, 0.68, 2.16);
    group.add(lens);

    const halo = new THREE.Mesh(new THREE.PlaneGeometry(0.54, 0.54), haloMat);
    halo.position.set(side * 0.56, 0.68, 2.19);
    group.add(halo);
    headlightNodes.push({ side, lens, halo });
  }

  const disposeTracker = attachVehicleDisposeTracker(group, fallbackGroup);

  void loadRawGlb('./models/car_vintage_van.glb').then((asset) => {
    const isDisposed = disposeTracker.isDisposed();
    disposeTracker.cleanup();
    if (isDisposed || !asset) return;

    const { model, bounds } = cloneGlbNormalized(asset.scene, {
      targetLength: 4.4,
      rotationY: 0,
    });

    enhanceVehicleInstanceMaterials(model);
    enableShadows(model);

    if (!bounds.isEmpty()) {
      const size = new THREE.Vector3();
      bounds.getSize(size);
      const frontZ = bounds.max.z - 0.115;
      const headY = bounds.min.y + size.y * 0.306;
      const headX = size.x * 0.248;
      for (let i = 0; i < headlightNodes.length; i++) {
        const entry = headlightNodes[i];
        entry.lens.position.set(entry.side * headX, headY, frontZ);
        entry.halo.position.set(entry.side * headX, headY, frontZ + 0.03);
        spotLights[i].position.set(entry.side * headX, headY, frontZ + 0.02);
      }
    }

    fallbackGroup.visible = false;
    group.add(model);
  });

  const setHeadlightsFlicker = (intensity: number): void => {
    const clamped = Math.max(0, intensity);
    headlightLensMat.emissiveIntensity = 1.45 * clamped;
    haloMat.opacity = Math.min(0.48, 0.36 * clamped);
    for (const spot of spotLights) {
      spot.intensity = 2.2 * clamped;
    }
  };

  return { group, setHeadlightsFlicker };
}
