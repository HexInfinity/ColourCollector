import * as THREE from 'three';
import type { ColorId } from '../../game/types';
import { TOY_PALETTE } from '../palette';

export interface LoopCannonSharedAssets {
  envTex: THREE.Texture;
  barrelGeo: THREE.LatheGeometry;
  wheelGeo: THREE.LatheGeometry;
  badgeGeo: THREE.PlaneGeometry;
  collarGeo: THREE.TorusGeometry;
  knobGeo: THREE.SphereGeometry;
  boreCapGeo: THREE.CircleGeometry;
  capBaseGeo: THREE.CylinderGeometry;
  capDomeGeo: THREE.SphereGeometry;
  orbGeo: THREE.SphereGeometry;
  puffGeo: THREE.SphereGeometry;
  softGlowTex: THREE.CanvasTexture;
  goldMetalMat: THREE.MeshPhysicalMaterial;
  wheelMat: THREE.MeshPhysicalMaterial;
  boreDarkMat: THREE.MeshStandardMaterial;
  vinylMats: Map<ColorId, THREE.MeshPhysicalMaterial>;
  badgeTextures: Map<number, THREE.CanvasTexture>;
  dispose: () => void;
}

export interface LoopCannonInstance {
  root: THREE.Group;
  turretGroup: THREE.Group;
  barrelRecoilGroup: THREE.Group;
  barrelMesh: THREE.Mesh;
  badgeMesh: THREE.Mesh;
  badgeMat: THREE.MeshBasicMaterial;
  wheels: THREE.Group[];
  color: ColorId;
  ammo: number;
  dispose: () => void;
}

export interface LoopMuzzlePuff {
  id: string;
  group: THREE.Group;
  flash: THREE.Sprite;
  flashMat: THREE.SpriteMaterial;
  puffs: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }>;
  puffMat: THREE.MeshStandardMaterial;
  age: number;
  duration: number;
}

function buildStudioEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#130f26');

  const domeCanvas = document.createElement('canvas');
  domeCanvas.width = 256;
  domeCanvas.height = 128;
  const ctx = domeCanvas.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, '#3a326b');
  grad.addColorStop(0.46, '#1c173b');
  grad.addColorStop(0.54, '#110d24');
  grad.addColorStop(1.0, '#1e193d');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  const domeTex = new THREE.CanvasTexture(domeCanvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;
  const domeGeo = new THREE.SphereGeometry(22, 24, 16);
  const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d')!;
  const rGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 62);
  rGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  rGrad.addColorStop(0.65, 'rgba(255, 252, 240, 0.85)');
  rGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  sCtx.fillStyle = rGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const softboxTex = new THREE.CanvasTexture(sCanvas);
  softboxTex.colorSpace = THREE.SRGBColorSpace;

  const origin = new THREE.Vector3(0, 0, 0);
  const panels: Array<{ geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial }> = [];
  const addSoftbox = (color: string, intensity: number, w: number, h: number, pos: THREE.Vector3) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      map: softboxTex,
      color: new THREE.Color(color).multiplyScalar(intensity),
      transparent: true,
      side: THREE.DoubleSide,
    });
    const panel = new THREE.Mesh(geo, mat);
    panel.position.copy(pos);
    panel.lookAt(origin);
    envScene.add(panel);
    panels.push({ geo, mat });
  };

  addSoftbox('#ffffff', 4.4, 9.5, 9.5, new THREE.Vector3(-3.5, 5.5, 8.8));
  addSoftbox('#fff5d6', 3.2, 7.5, 7.5, new THREE.Vector3(6.5, 4.5, 6.5));
  addSoftbox('#c4b5fd', 3.4, 12.0, 4.0, new THREE.Vector3(0, -8.8, 4.0));

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  domeTex.dispose();
  domeGeo.dispose();
  domeMat.dispose();
  softboxTex.dispose();
  panels.forEach((p) => {
    p.geo.dispose();
    p.mat.dispose();
  });

  return rt.texture;
}

function createToyCannonBarrelGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.18, 0.02),
    new THREE.Vector2(0.32, 0.09),
    new THREE.Vector2(0.42, 0.21),
    new THREE.Vector2(0.46, 0.36),
    new THREE.Vector2(0.44, 0.50),
  ];

  const waistSteps = 20;
  for (let i = 1; i <= waistSteps; i++) {
    const t = i / waistSteps;
    const y = 0.5 + t * (1.36 - 0.5);
    const s = t * t * (3 - 2 * t);
    const r = THREE.MathUtils.lerp(0.44, 0.305, Math.pow(s, 0.85));
    points.push(new THREE.Vector2(r, y));
  }

  points.push(new THREE.Vector2(0.335, 1.4));
  points.push(new THREE.Vector2(0.372, 1.46));
  points.push(new THREE.Vector2(0.382, 1.53));
  points.push(new THREE.Vector2(0.362, 1.59));
  points.push(new THREE.Vector2(0.315, 1.625));
  points.push(new THREE.Vector2(0.255, 1.605));
  points.push(new THREE.Vector2(0.235, 1.52));
  points.push(new THREE.Vector2(0.225, 1.05));
  points.push(new THREE.Vector2(0.0, 1.05));

  const geo = new THREE.LatheGeometry(points, 40);
  geo.rotateX(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createBeveledWheelGeometry(): THREE.LatheGeometry {
  const points = [
    new THREE.Vector2(0.0, -0.11),
    new THREE.Vector2(0.18, -0.11),
    new THREE.Vector2(0.21, -0.145),
    new THREE.Vector2(0.295, -0.145),
    new THREE.Vector2(0.328, -0.115),
    new THREE.Vector2(0.335, 0.0),
    new THREE.Vector2(0.328, 0.115),
    new THREE.Vector2(0.295, 0.145),
    new THREE.Vector2(0.21, 0.145),
    new THREE.Vector2(0.18, 0.11),
    new THREE.Vector2(0.0, 0.11),
  ];
  const geo = new THREE.LatheGeometry(points, 32);
  geo.rotateZ(Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function createCurvedTopBadgeGeometry(): THREE.PlaneGeometry {
  const width = 0.68;
  const length = 0.62;
  const geo = new THREE.PlaneGeometry(width, length, 18, 10);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  const bendRadius = 0.46;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const zNorm = (z + length / 2) / length;
    const localRadius = THREE.MathUtils.lerp(0.49, 0.42, zNorm);
    const angle = x / bendRadius;
    pos.setXYZ(i, Math.sin(angle) * localRadius, Math.cos(angle) * localRadius + 0.025, z);
  }
  geo.computeVertexNormals();
  return geo;
}

function createSoftGlowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 4, 64, 64, 60);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.4, 'rgba(255, 245, 200, 0.78)');
  grad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getOrCreateAmmoBadgeTexture(
  cache: Map<number, THREE.CanvasTexture>,
  ammo: number,
): THREE.CanvasTexture {
  const clamped = Math.max(0, Math.round(ammo));
  const existing = cache.get(clamped);
  if (existing) return existing;

  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const text = String(clamped);
  ctx.font = '900 132px "Fredoka", "Inter", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  if ('paintOrder' in ctx) {
    (ctx as CanvasRenderingContext2D & { paintOrder: string }).paintOrder = 'stroke fill';
  }

  const cx = size / 2;
  const cy = size / 2 + 4;

  ctx.fillStyle = 'rgba(15, 11, 34, 0.45)';
  ctx.strokeStyle = 'rgba(15, 11, 34, 0.45)';
  ctx.lineWidth = 26;
  ctx.strokeText(text, cx, cy + 8);
  ctx.fillText(text, cx, cy + 8);

  ctx.strokeStyle = '#181330';
  ctx.lineWidth = 24;
  ctx.strokeText(text, cx, cy);

  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, cx, cy);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cache.set(clamped, tex);
  return tex;
}

export function createLoopCannonSharedAssets(
  renderer: THREE.WebGLRenderer,
): LoopCannonSharedAssets {
  const envTex = buildStudioEnvironment(renderer);
  const barrelGeo = createToyCannonBarrelGeometry();
  const wheelGeo = createBeveledWheelGeometry();
  const badgeGeo = createCurvedTopBadgeGeometry();
  const collarGeo = new THREE.TorusGeometry(0.145, 0.036, 16, 28);
  const knobGeo = new THREE.SphereGeometry(0.105, 20, 16);
  const boreCapGeo = new THREE.CircleGeometry(0.23, 24);
  const capBaseGeo = new THREE.CylinderGeometry(0.088, 0.098, 0.06, 18);
  capBaseGeo.rotateZ(Math.PI / 2);
  const capDomeGeo = new THREE.SphereGeometry(0.086, 18, 14);
  const orbGeo = new THREE.SphereGeometry(0.18, 18, 16);
  const puffGeo = new THREE.SphereGeometry(0.11, 10, 10);
  const softGlowTex = createSoftGlowTexture();

  const goldMetalMat = new THREE.MeshPhysicalMaterial({
    color: '#ffcf48',
    metalness: 0.94,
    roughness: 0.16,
    clearcoat: 0.75,
    clearcoatRoughness: 0.08,
    envMapIntensity: 2.2,
  });

  const wheelMat = new THREE.MeshPhysicalMaterial({
    color: '#362c54',
    roughness: 0.34,
    metalness: 0.08,
    clearcoat: 0.45,
    clearcoatRoughness: 0.2,
  });

  const boreDarkMat = new THREE.MeshStandardMaterial({
    color: '#181428',
    roughness: 0.85,
    metalness: 0.05,
  });

  const vinylMats = new Map<ColorId, THREE.MeshPhysicalMaterial>();
  const badgeTextures = new Map<number, THREE.CanvasTexture>();

  return {
    envTex,
    barrelGeo,
    wheelGeo,
    badgeGeo,
    collarGeo,
    knobGeo,
    boreCapGeo,
    capBaseGeo,
    capDomeGeo,
    orbGeo,
    puffGeo,
    softGlowTex,
    goldMetalMat,
    wheelMat,
    boreDarkMat,
    vinylMats,
    badgeTextures,
    dispose: () => {
      envTex.dispose();
      barrelGeo.dispose();
      wheelGeo.dispose();
      badgeGeo.dispose();
      collarGeo.dispose();
      knobGeo.dispose();
      boreCapGeo.dispose();
      capBaseGeo.dispose();
      capDomeGeo.dispose();
      orbGeo.dispose();
      puffGeo.dispose();
      softGlowTex.dispose();
      goldMetalMat.dispose();
      wheelMat.dispose();
      boreDarkMat.dispose();
      vinylMats.forEach((m) => m.dispose());
      badgeTextures.forEach((t) => t.dispose());
      vinylMats.clear();
      badgeTextures.clear();
    },
  };
}

function getVinylMaterial(
  assets: LoopCannonSharedAssets,
  color: ColorId,
): THREE.MeshPhysicalMaterial {
  const existing = assets.vinylMats.get(color);
  if (existing) return existing;
  const pal = TOY_PALETTE[color];
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(pal.fill),
    roughness: 0.2,
    metalness: 0.04,
    clearcoat: 1.0,
    clearcoatRoughness: 0.11,
    reflectivity: 0.92,
    envMapIntensity: 1.45,
  });
  assets.vinylMats.set(color, mat);
  return mat;
}

export function buildLoopCannonInstance(
  assets: LoopCannonSharedAssets,
  color: ColorId,
  ammo: number,
): LoopCannonInstance {
  const root = new THREE.Group();
  const turretGroup = new THREE.Group();
  turretGroup.position.y = 0.34;
  root.add(turretGroup);

  const barrelRecoilGroup = new THREE.Group();
  barrelRecoilGroup.position.z = -0.68;
  turretGroup.add(barrelRecoilGroup);

  const barrelMesh = new THREE.Mesh(assets.barrelGeo, getVinylMaterial(assets, color));
  barrelRecoilGroup.add(barrelMesh);

  const boreCapMesh = new THREE.Mesh(assets.boreCapGeo, assets.boreDarkMat);
  boreCapMesh.position.set(0, 0, 1.38);
  barrelRecoilGroup.add(boreCapMesh);

  const collarMesh = new THREE.Mesh(assets.collarGeo, assets.goldMetalMat);
  collarMesh.position.z = -0.025;
  barrelRecoilGroup.add(collarMesh);

  const knobMesh = new THREE.Mesh(assets.knobGeo, assets.goldMetalMat);
  knobMesh.position.z = -0.105;
  barrelRecoilGroup.add(knobMesh);

  const badgeMat = new THREE.MeshBasicMaterial({
    map: getOrCreateAmmoBadgeTexture(assets.badgeTextures, ammo),
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
  const badgeMesh = new THREE.Mesh(assets.badgeGeo, badgeMat);
  badgeMesh.position.set(0, 0.015, 0.52);
  barrelRecoilGroup.add(badgeMesh);

  const wheels: THREE.Group[] = [];
  [-1, 1].forEach((side) => {
    const wheelAssembly = new THREE.Group();
    wheelAssembly.position.set(side * 0.47, 0.0, -0.26);
    turretGroup.add(wheelAssembly);

    const wheelMesh = new THREE.Mesh(assets.wheelGeo, assets.wheelMat);
    wheelAssembly.add(wheelMesh);

    const capBase = new THREE.Mesh(assets.capBaseGeo, assets.goldMetalMat);
    capBase.position.x = side * 0.125;
    wheelAssembly.add(capBase);

    const capDome = new THREE.Mesh(assets.capDomeGeo, assets.goldMetalMat);
    capDome.scale.set(0.65, 1.0, 1.0);
    capDome.position.x = side * 0.15;
    wheelAssembly.add(capDome);

    wheels.push(wheelAssembly);
  });

  return {
    root,
    turretGroup,
    barrelRecoilGroup,
    barrelMesh,
    badgeMesh,
    badgeMat,
    wheels,
    color,
    ammo,
    dispose: () => {
      badgeMat.dispose();
    },
  };
}

/**
 * Positions and orients a 3D vinyl cannon on the orthographic board overlay.
 * Note: BoardCanvas uses +X right, +Y down. Our Three.js camera looks down -Z,
 * so screen (cx, cy) maps to (cx, -cy, zOffset).
 * Local cannon forward (+Z) is aligned with screen aim direction `(cos(angle), -sin(angle), 0)`.
 */
export function applyLoopCannonPose(
  assets: LoopCannonSharedAssets,
  inst: LoopCannonInstance,
  cx: number,
  cy: number,
  angle: number,
  ammo: number,
  recoil: number,
  wheelSpin: number,
  cellSize: number,
): void {
  if (inst.color !== inst.color) {
    // No-op; color updates handled below if needed
  }
  if (inst.ammo !== ammo) {
    inst.ammo = ammo;
    inst.badgeMat.map = getOrCreateAmmoBadgeTexture(assets.badgeTextures, ammo);
    inst.badgeMat.needsUpdate = true;
  }

  const unitScale = Math.max(17, cellSize * 1.1);
  inst.root.position.set(cx, -cy, 36);
  inst.root.scale.setScalar(unitScale);

  // Rotate from canonical cannon space (+Z forward, +Y up toward camera) into screen space:
  // First rotateX(PI/2) so local +Y faces +Z (toward camera) and local +Z faces -Y (down screen).
  // Then rotateZ around screen normal so cannon points along (cos(angle), -sin(angle)).
  // Also tilt slightly (0.18 rad) so the chubby silhouette & wheels read with 3D depth.
  inst.root.rotation.order = 'ZYX';
  inst.root.rotation.set(Math.PI / 2 - 0.18, 0, Math.PI / 2 - angle);

  // Keep the curved top ammo number upright relative to screen top!
  // When pointing up (angle ~ -PI/2, top-half of screen from bottom edge), badge would read upside-down unless flipped.
  const normSin = Math.sin(angle);
  const flipBadge = normSin < -0.25;
  inst.badgeMesh.rotation.y = flipBadge ? Math.PI : 0;

  // Squash-and-stretch recoil
  const r = Math.max(0, Math.min(1, recoil));
  inst.barrelRecoilGroup.position.z = -0.68 - r * 0.24;
  inst.barrelRecoilGroup.scale.set(1 + r * 0.12, 1 + r * 0.12, 1 - r * 0.16);

  // Wheel roll
  for (const w of inst.wheels) {
    w.rotation.x = wheelSpin;
  }
}

export function updateLoopCannonColor(
  assets: LoopCannonSharedAssets,
  inst: LoopCannonInstance,
  color: ColorId,
): void {
  if (inst.color === color) return;
  inst.color = color;
  inst.barrelMesh.material = getVinylMaterial(assets, color);
}

export function buildLoopMuzzlePuff(
  assets: LoopCannonSharedAssets,
  id: string,
  sx: number,
  sy: number,
  tx: number,
  ty: number,
): LoopMuzzlePuff {
  const group = new THREE.Group();
  group.position.set(sx, -sy, 42);

  const flashMat = new THREE.SpriteMaterial({
    map: assets.softGlowTex,
    color: '#fff3b0',
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flash = new THREE.Sprite(flashMat);
  flash.scale.set(26, 26, 1);
  group.add(flash);

  const dirX = tx - sx;
  const dirY = -(ty - sy);
  const len = Math.max(1, Math.hypot(dirX, dirY));
  const nx = dirX / len;
  const ny = dirY / len;

  const puffMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.9,
    transparent: true,
    opacity: 0.82,
  });

  const puffs: Array<{ mesh: THREE.Mesh; vel: THREE.Vector3 }> = [];
  for (let i = 0; i < 5; i++) {
    const mesh = new THREE.Mesh(assets.puffGeo, puffMat);
    mesh.scale.setScalar(22);
    const vel = new THREE.Vector3(
      nx * (55 + Math.random() * 45) + (Math.random() - 0.5) * 40,
      ny * (55 + Math.random() * 45) + (Math.random() - 0.5) * 40,
      15 + Math.random() * 20,
    );
    group.add(mesh);
    puffs.push({ mesh, vel });
  }

  return {
    id,
    group,
    flash,
    flashMat,
    puffs,
    puffMat,
    age: 0,
    duration: 0.34,
  };
}
