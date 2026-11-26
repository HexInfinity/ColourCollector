import * as THREE from 'three';
import { createHexNutMesh, NUT_HEIGHT, type NutIconId } from './HexNut3D';

export const WASHER_RADIUS = 1.24;
export const WASHER_HEIGHT = 0.24;
export const SHAFT_BASE_RADIUS = 0.34;
export const SHAFT_THREAD_DEPTH = 0.04;
export const SHAFT_HEIGHT = 6.26;

let cachedWasherGeo: THREE.BufferGeometry | null = null;
let cachedWasherMat: THREE.MeshStandardMaterial | null = null;
let cachedShaftGeo: THREE.BufferGeometry | null = null;
let cachedShaftMat: THREE.MeshStandardMaterial | null = null;
let cachedShadowGeo: THREE.PlaneGeometry | null = null;
let cachedShadowMat: THREE.MeshBasicMaterial | null = null;

function createBrushedMetalTexture(): THREE.CanvasTexture {
  const S = 256;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const half = S / 2;

  ctx.fillStyle = '#c8cfd8';
  ctx.fillRect(0, 0, S, S);
  for (let r = 8; r < half; r += 2) {
    const tone = 180 + Math.round(Math.sin(r * 1.4) * 28 + ((r * 37) % 18));
    ctx.strokeStyle = `rgb(${tone}, ${tone + 3}, ${tone + 7})`;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.arc(half, half, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createHelicalThreadNormalMap(): THREE.CanvasTexture {
  const W = 128;
  const H = 256;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(W, H);

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Slight ~4.5 degree helical cant + brushed horizontal micro-grain
      const u = x / W;
      const v = y / H;
      const threadPhase = (v * 34 + u) * Math.PI * 2;
      const dPhaseDv = 34 * Math.PI * 2;
      const slopeY = Math.cos(threadPhase) * 0.28 + Math.sin(v * 95) * 0.04;
      const slopeX = Math.cos(threadPhase) * (1 / dPhaseDv) * 3.5;

      let nx = -slopeX;
      let ny = -slopeY;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * W + x) * 4;
      img.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      img.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      img.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      img.data[idx + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function createFloorShadowMaterial(): THREE.MeshBasicMaterial {
  if (cachedShadowMat) return cachedShadowMat;
  const S = 128;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(S / 2, S / 2, 6, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(6, 4, 18, 0.72)');
  g.addColorStop(0.58, 'rgba(6, 4, 18, 0.36)');
  g.addColorStop(1, 'rgba(6, 4, 18, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, S, S);
  const tex = new THREE.CanvasTexture(c);
  cachedShadowMat = new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    depthWrite: false,
  });
  return cachedShadowMat;
}

function getWasherGeometry(): THREE.BufferGeometry {
  if (cachedWasherGeo) return cachedWasherGeo;
  const R = WASHER_RADIUS;
  const H = WASHER_HEIGHT;
  const profile = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(R - 0.06, 0.0),
    new THREE.Vector2(R, 0.045),
    new THREE.Vector2(R, H - 0.06),
    new THREE.Vector2(R - 0.06, H),
    new THREE.Vector2(R - 0.16, H),
    new THREE.Vector2(0.45, H),
    new THREE.Vector2(0.40, H - 0.03),
    new THREE.Vector2(0.0, H - 0.03),
  ];
  const geo = new THREE.LatheGeometry(profile, 64);
  geo.computeVertexNormals();
  cachedWasherGeo = geo;
  return geo;
}

function getWasherMaterial(): THREE.MeshStandardMaterial {
  if (cachedWasherMat) return cachedWasherMat;
  cachedWasherMat = new THREE.MeshStandardMaterial({
    color: 0xc2cbd6,
    map: createBrushedMetalTexture(),
    metalness: 0.9,
    roughness: 0.22,
    envMapIntensity: 1.15,
  });
  return cachedWasherMat;
}

function getBoltShaftGeometry(): THREE.BufferGeometry {
  if (cachedShaftGeo) return cachedShaftGeo;

  const points: THREE.Vector2[] = [];
  const shades: number[] = [];

  const yStart = WASHER_HEIGHT - 0.04;
  const yCapStart = SHAFT_HEIGHT - 0.14;
  const numThreads = 34;
  const subPerThread = 7;
  const totalThreadSegs = numThreads * subPerThread;

  points.push(new THREE.Vector2(0.0, yStart));
  shades.push(0.68);

  for (let i = 0; i <= totalThreadSegs; i++) {
    const t = i / totalThreadSegs;
    const y = yStart + (yCapStart - yStart) * t;
    const phase = (i / subPerThread) * Math.PI * 2;
    const ridge = Math.sin(phase);
    // Crisper V-crest, deep machined steel thread trough
    const shaped = ridge >= 0 ? Math.pow(ridge, 0.72) : -Math.pow(-ridge, 1.15);
    const r = SHAFT_BASE_RADIUS + shaped * SHAFT_THREAD_DEPTH;
    const ao = 0.22 + 0.78 * ((shaped + 1) * 0.5);
    points.push(new THREE.Vector2(r, y));
    shades.push(ao);
  }

  // Sharp flat machined screw crown + 45-deg bevel (duplicated edge vertex keeps top planar!)
  points.push(new THREE.Vector2(SHAFT_BASE_RADIUS - 0.015, yCapStart + 0.03));
  shades.push(0.88);
  points.push(new THREE.Vector2(SHAFT_BASE_RADIUS - 0.1, SHAFT_HEIGHT));
  shades.push(0.98);
  points.push(new THREE.Vector2(SHAFT_BASE_RADIUS - 0.101, SHAFT_HEIGHT));
  shades.push(1.0);
  points.push(new THREE.Vector2(0.0, SHAFT_HEIGHT));
  shades.push(1.0);

  const radialSegs = 64;
  const geo = new THREE.LatheGeometry(points, radialSegs);
  const posAttr = geo.getAttribute('position');
  const vCount = posAttr.count;
  const colors = new Float32Array(vCount * 3);
  const ringPts = points.length;

  // LatheGeometry creates radialSegs + 1 columns of ringPts vertices each
  for (let col = 0; col <= radialSegs; col++) {
    for (let row = 0; row < ringPts; row++) {
      const vIdx = col * ringPts + row;
      const ao = shades[row] ?? 1.0;
      colors[vIdx * 3] = ao;
      colors[vIdx * 3 + 1] = ao;
      colors[vIdx * 3 + 2] = ao;
    }
  }
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();
  cachedShaftGeo = geo;
  return geo;
}

function getBoltShaftMaterial(): THREE.MeshStandardMaterial {
  if (cachedShaftMat) return cachedShaftMat;
  cachedShaftMat = new THREE.MeshStandardMaterial({
    color: 0xb2bcc9,
    metalness: 0.9,
    roughness: 0.24,
    envMapIntensity: 1.15,
    normalMap: createHelicalThreadNormalMap(),
    normalScale: new THREE.Vector2(0.68, 0.68),
    vertexColors: true,
  });
  return cachedShaftMat;
}

/** Assigns explicit studio envMap to chrome/steel hardware so nuts can scale scene.environmentIntensity independently. */
export function setHardwareEnvMap(envMap: THREE.Texture | null): void {
  const washerMat = getWasherMaterial();
  washerMat.envMap = envMap;
  washerMat.needsUpdate = true;
  const shaftMat = getBoltShaftMaterial();
  shaftMat.envMap = envMap;
  shaftMat.needsUpdate = true;
}

/** Floor ambient contact shadow + circular brushed steel washer base */
export function createWasherBaseGroup(): THREE.Group {
  const g = new THREE.Group();
  if (!cachedShadowGeo) {
    cachedShadowGeo = new THREE.PlaneGeometry(WASHER_RADIUS * 2.55, WASHER_RADIUS * 2.55);
  }
  const shadow = new THREE.Mesh(cachedShadowGeo, createFloorShadowMaterial());
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0.06, 0.002, 0.08);
  g.add(shadow);

  const washer = new THREE.Mesh(getWasherGeometry(), getWasherMaterial());
  g.add(washer);
  return g;
}

/** Threaded brushed-steel bolt shaft protruding neatly above a 4-nut stack */
export function createBoltShaftMesh(): THREE.Mesh {
  return new THREE.Mesh(getBoltShaftGeometry(), getBoltShaftMaterial());
}

/** Stubby dark-purple closed hex cap on circular washer (bottom-right locked/extra slot) */
export function createLockedStubAssembly(
  color = '#43306b',
  icon: NutIconId = 'none',
): THREE.Group {
  const g = createWasherBaseGroup();
  const capNut = createHexNutMesh({
    color,
    icon,
    closedCap: true,
  });
  capNut.position.y = WASHER_HEIGHT + NUT_HEIGHT * 0.5 - 0.015;
  g.add(capNut);
  return g;
}
