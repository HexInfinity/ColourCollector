import * as THREE from 'three';
import type { ColorId } from '../../game/types';
import { TOY_PALETTE } from '../palette';

export interface StylizedDartInstance {
  root: THREE.Group;
  bodySpin: THREE.Group;
  updateSparkles: (simTime: number) => void;
  color: ColorId;
}

export interface PopBurstInstance {
  group: THREE.Group;
  age: number;
  maxAge: number;
  update: (progress: number) => void;
}

export interface BalloonPopSharedAssets {
  envTex: THREE.Texture;
  balloonGeo: THREE.LatheGeometry;
  collarGeo: THREE.TorusGeometry;
  knotGeo: THREE.ConeGeometry;
  armorRingGeo: THREE.TorusGeometry;
  barrelGeo: THREE.LatheGeometry;
  tipGeo: THREE.LatheGeometry;
  finGeo: THREE.ExtrudeGeometry;
  shaftGeo: THREE.LatheGeometry;
  trailPlaneGeo: THREE.PlaneGeometry;
  quiverCupGeo: THREE.LatheGeometry;
  flashGeo: THREE.SphereGeometry;
  ringGeo: THREE.RingGeometry;
  shardGeo: THREE.PlaneGeometry;
  sparkGeo: THREE.OctahedronGeometry;
  sparkleTex: THREE.CanvasTexture;
  chromeMat: THREE.MeshPhysicalMaterial;
  brassMat: THREE.MeshPhysicalMaterial;
  armorMat: THREE.MeshPhysicalMaterial;
  sparkMat: THREE.MeshBasicMaterial;
  balloonMaterials: Map<ColorId, THREE.MeshPhysicalMaterial>;
  metallicBalloonMaterials: Map<ColorId, THREE.MeshPhysicalMaterial>;
  vinylMaterials: Map<ColorId, THREE.MeshPhysicalMaterial>;
  trailMaterials: Map<ColorId, THREE.MeshBasicMaterial>;
  ringMaterials: Map<ColorId, THREE.MeshBasicMaterial>;
  shardMaterials: Map<ColorId, THREE.MeshPhysicalMaterial>;
  dispose: () => void;
}

function getBalloonHex(color: ColorId): string {
  if (color === 'dark') return '#4b4570';
  if (color === 'white') return '#e2e8f0';
  return TOY_PALETTE[color].fill;
}

function buildStudioReflectionEnvironment(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();

  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#0c0a1d');

  const domeCanvas = document.createElement('canvas');
  domeCanvas.width = 256;
  domeCanvas.height = 128;
  const dCtx = domeCanvas.getContext('2d')!;
  const dGrad = dCtx.createLinearGradient(0, 0, 0, 128);
  dGrad.addColorStop(0.0, '#3a356e');
  dGrad.addColorStop(0.45, '#191538');
  dGrad.addColorStop(0.5, '#090714');
  dGrad.addColorStop(0.56, '#2a224a');
  dGrad.addColorStop(1.0, '#120f26');
  dCtx.fillStyle = dGrad;
  dCtx.fillRect(0, 0, 256, 128);

  const domeTex = new THREE.CanvasTexture(domeCanvas);
  domeTex.colorSpace = THREE.SRGBColorSpace;
  const domeGeo = new THREE.SphereGeometry(20, 20, 14);
  const domeMat = new THREE.MeshBasicMaterial({ map: domeTex, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  const origin = new THREE.Vector3(0, 0, 0);
  const softboxGeos: THREE.BufferGeometry[] = [];
  const softboxMats: THREE.Material[] = [];
  const addSoftbox = (color: string, intensity: number, w: number, h: number, pos: THREE.Vector3) => {
    const g = new THREE.PlaneGeometry(w, h);
    const m = new THREE.MeshBasicMaterial({
      color: new THREE.Color(color).multiplyScalar(intensity),
      side: THREE.DoubleSide,
    });
    softboxGeos.push(g);
    softboxMats.push(m);
    const mesh = new THREE.Mesh(g, m);
    mesh.position.copy(pos);
    mesh.lookAt(origin);
    envScene.add(mesh);
  };
  addSoftbox('#fffaf0', 6.5, 2.4, 14.0, new THREE.Vector3(6.5, 4.5, 7.5));
  addSoftbox('#d8f3ff', 5.2, 1.6, 13.0, new THREE.Vector3(-7.5, 3.8, -5.5));
  addSoftbox('#ffffff', 4.5, 10.0, 2.2, new THREE.Vector3(0, 11.0, 2.0));
  addSoftbox('#ffe082', 3.4, 3.5, 8.0, new THREE.Vector3(7.0, -3.5, 4.5));

  const target = pmrem.fromScene(envScene, 0.025);
  domeGeo.dispose();
  domeMat.dispose();
  domeTex.dispose();
  softboxGeos.forEach((g) => g.dispose());
  softboxMats.forEach((m) => m.dispose());
  pmrem.dispose();
  return target.texture;
}

function createTrailStreakTexture(hexColor: string): THREE.CanvasTexture {
  const width = 128;
  const height = 256;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  const vGrad = ctx.createLinearGradient(0, 0, 0, height);
  vGrad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  vGrad.addColorStop(0.14, 'rgba(255, 255, 255, 0.92)');
  vGrad.addColorStop(0.55, 'rgba(255, 255, 255, 0.36)');
  vGrad.addColorStop(1.0, 'rgba(255, 255, 255, 0.0)');

  const hGrad = ctx.createLinearGradient(0, 0, width, 0);
  hGrad.addColorStop(0.0, 'rgba(0, 0, 0, 0)');
  hGrad.addColorStop(0.1, hexColor + '44');
  hGrad.addColorStop(0.26, hexColor + 'dd');
  hGrad.addColorStop(0.38, '#ffffff');
  hGrad.addColorStop(0.62, '#ffffff');
  hGrad.addColorStop(0.74, hexColor + 'dd');
  hGrad.addColorStop(0.9, hexColor + '44');
  hGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');

  ctx.fillStyle = hGrad;
  ctx.fillRect(0, 0, width, height);

  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, width, height);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSparkleTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
  grad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.25, 'rgba(255, 248, 210, 0.92)');
  grad.addColorStop(0.55, 'rgba(255, 215, 100, 0.35)');
  grad.addColorStop(1.0, 'rgba(255, 200, 60, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createTaperedBalloonGeometry(): THREE.LatheGeometry {
  const pts: THREE.Vector2[] = [];
  const steps = 30;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const angle = t * Math.PI;
    const sinA = Math.sin(angle);
    const cosA = Math.cos(angle);
    const y = t >= 0.5 ? -0.44 * cosA + 0.06 : -0.52 * cosA - 0.08 * (1 - sinA) + 0.06;
    const lowerBlend = t < 0.56 ? 0.46 + 0.54 * Math.sin((t / 0.56) * (Math.PI / 2)) : 1.0;
    const r = Math.max(0.001, 0.40 * sinA * lowerBlend);
    pts.push(new THREE.Vector2(r, y));
  }
  const geo = new THREE.LatheGeometry(pts, 28);
  geo.computeVertexNormals();
  return geo;
}

function createSlimBrassBarrelGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [];
  const totalHeight = 0.78;
  const samples = 120;
  const grooveCenters = [0.26, 0.38, 0.5, 0.62, 0.74];
  const grooveHalfWidth = 0.024;
  const grooveDepth = 0.013;

  for (let i = 0; i <= samples; i++) {
    const t = i / samples;
    const y = t * totalHeight;
    const envelope = Math.sin(Math.pow(t, 0.82) * Math.PI);
    let r = 0.045 + 0.043 * Math.pow(envelope, 0.68);
    if (t < 0.05) r = THREE.MathUtils.lerp(0.047, r, t / 0.05);
    else if (t > 0.93) r = THREE.MathUtils.lerp(r, 0.036, (t - 0.93) / 0.07);

    for (let g = 0; g < grooveCenters.length; g++) {
      const dist = Math.abs(t - grooveCenters[g]);
      if (dist < grooveHalfWidth) {
        r -= grooveDepth * Math.pow(Math.cos((dist / grooveHalfWidth) * (Math.PI / 2)), 0.55);
      }
    }
    points.push(new THREE.Vector2(Math.max(0.01, r), y));
  }
  const geo = new THREE.LatheGeometry(points, 32);
  geo.computeVertexNormals();
  return geo;
}

function createThinNeedleTipGeometry(): THREE.LatheGeometry {
  const points: THREE.Vector2[] = [
    new THREE.Vector2(0.036, 0.0),
    new THREE.Vector2(0.038, 0.014),
    new THREE.Vector2(0.031, 0.034),
    new THREE.Vector2(0.022, 0.056),
  ];
  for (let i = 1; i <= 24; i++) {
    const u = i / 24;
    const y = 0.056 + u * 0.624;
    const r = 0.022 * Math.pow(1 - u, 0.92) + 0.002 * (1 - u);
    points.push(new THREE.Vector2(Math.max(0.0015, r), y));
  }
  points.push(new THREE.Vector2(0.0, 0.682));
  const geo = new THREE.LatheGeometry(points, 20);
  geo.computeVertexNormals();
  return geo;
}

function createBeveledFinGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0.03);
  shape.bezierCurveTo(0.09, 0.005, 0.3, -0.09, 0.32, -0.25);
  shape.bezierCurveTo(0.34, -0.41, 0.27, -0.56, 0.15, -0.6);
  shape.bezierCurveTo(0.08, -0.62, 0.035, -0.56, 0, -0.52);
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.02,
    bevelSize: 0.018,
    bevelSegments: 4,
    curveSegments: 16,
  });
  geo.translate(0, 0, -0.007);
  geo.computeVertexNormals();
  return geo;
}

export function createBalloonPopSharedAssets(renderer: THREE.WebGLRenderer): BalloonPopSharedAssets {
  const envTex = buildStudioReflectionEnvironment(renderer);
  const balloonGeo = createTaperedBalloonGeometry();
  const collarGeo = new THREE.TorusGeometry(0.064, 0.024, 10, 16);
  const knotGeo = new THREE.ConeGeometry(0.072, 0.09, 12);
  const armorRingGeo = new THREE.TorusGeometry(0.415, 0.032, 10, 22);
  const barrelGeo = createSlimBrassBarrelGeometry();
  const tipGeo = createThinNeedleTipGeometry();
  const finGeo = createBeveledFinGeometry();
  const shaftGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -1.0),
      new THREE.Vector2(0.024, -0.98),
      new THREE.Vector2(0.032, -0.84),
      new THREE.Vector2(0.038, -0.42),
      new THREE.Vector2(0.044, -0.18),
      new THREE.Vector2(0.048, -0.05),
    ],
    20,
  );
  const trailPlaneGeo = new THREE.PlaneGeometry(0.56, 2.05);
  trailPlaneGeo.translate(0, -1.025, 0);

  const quiverCupGeo = new THREE.LatheGeometry(
    [
      new THREE.Vector2(0.0, -0.42),
      new THREE.Vector2(0.42, -0.42),
      new THREE.Vector2(0.46, -0.37),
      new THREE.Vector2(0.46, 0.36),
      new THREE.Vector2(0.44, 0.41),
      new THREE.Vector2(0.38, 0.43),
      new THREE.Vector2(0.33, 0.4),
      new THREE.Vector2(0.33, -0.3),
      new THREE.Vector2(0.0, -0.3),
    ],
    24,
  );

  const flashGeo = new THREE.SphereGeometry(0.44, 14, 10);
  const ringGeo = new THREE.RingGeometry(0.36, 0.52, 24);
  const shardGeo = new THREE.PlaneGeometry(0.2, 0.14);
  const sparkGeo = new THREE.OctahedronGeometry(0.11, 0);
  const sparkleTex = createSparkleTexture();

  const chromeMat = new THREE.MeshPhysicalMaterial({
    color: '#f4f7fb',
    metalness: 1.0,
    roughness: 0.08,
    envMapIntensity: 2.5,
    clearcoat: 0.4,
    clearcoatRoughness: 0.06,
  });
  const brassMat = new THREE.MeshPhysicalMaterial({
    color: '#f5b82e',
    metalness: 0.96,
    roughness: 0.14,
    clearcoat: 0.6,
    clearcoatRoughness: 0.08,
    envMapIntensity: 2.2,
  });
  const armorMat = new THREE.MeshPhysicalMaterial({
    color: '#f1f5f9',
    metalness: 0.96,
    roughness: 0.12,
    envMapIntensity: 2.2,
    clearcoat: 0.6,
  });
  const sparkMat = new THREE.MeshBasicMaterial({ color: '#fef08a', transparent: true, opacity: 1 });

  const balloonMaterials = new Map<ColorId, THREE.MeshPhysicalMaterial>();
  const metallicBalloonMaterials = new Map<ColorId, THREE.MeshPhysicalMaterial>();
  const vinylMaterials = new Map<ColorId, THREE.MeshPhysicalMaterial>();
  const trailMaterials = new Map<ColorId, THREE.MeshBasicMaterial>();
  const ringMaterials = new Map<ColorId, THREE.MeshBasicMaterial>();
  const shardMaterials = new Map<ColorId, THREE.MeshPhysicalMaterial>();
  const streakTextures: THREE.Texture[] = [];

  for (const id of Object.keys(TOY_PALETTE) as ColorId[]) {
    const hex = getBalloonHex(id);
    balloonMaterials.set(
      id,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.14,
        metalness: 0.04,
        clearcoat: 1.0,
        clearcoatRoughness: 0.08,
        reflectivity: 0.95,
      }),
    );
    metallicBalloonMaterials.set(
      id,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.2,
        metalness: 0.55,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        reflectivity: 0.95,
      }),
    );
    vinylMaterials.set(
      id,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.18,
        metalness: 0.05,
        clearcoat: 1.0,
        clearcoatRoughness: 0.1,
        reflectivity: 0.92,
      }),
    );
    const streakTex = createTrailStreakTexture(hex);
    streakTextures.push(streakTex);
    trailMaterials.set(
      id,
      new THREE.MeshBasicMaterial({
        map: streakTex,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        opacity: 0.92,
      }),
    );
    ringMaterials.set(
      id,
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(hex),
        transparent: true,
        opacity: 0.95,
        side: THREE.DoubleSide,
      }),
    );
    shardMaterials.set(
      id,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(hex),
        roughness: 0.16,
        clearcoat: 1.0,
        side: THREE.DoubleSide,
      }),
    );
  }

  return {
    envTex,
    balloonGeo,
    collarGeo,
    knotGeo,
    armorRingGeo,
    barrelGeo,
    tipGeo,
    finGeo,
    shaftGeo,
    trailPlaneGeo,
    quiverCupGeo,
    flashGeo,
    ringGeo,
    shardGeo,
    sparkGeo,
    sparkleTex,
    chromeMat,
    brassMat,
    armorMat,
    sparkMat,
    balloonMaterials,
    metallicBalloonMaterials,
    vinylMaterials,
    trailMaterials,
    ringMaterials,
    shardMaterials,
    dispose: () => {
      envTex.dispose();
      balloonGeo.dispose();
      collarGeo.dispose();
      knotGeo.dispose();
      armorRingGeo.dispose();
      barrelGeo.dispose();
      tipGeo.dispose();
      finGeo.dispose();
      shaftGeo.dispose();
      trailPlaneGeo.dispose();
      quiverCupGeo.dispose();
      flashGeo.dispose();
      ringGeo.dispose();
      shardGeo.dispose();
      sparkGeo.dispose();
      sparkleTex.dispose();
      chromeMat.dispose();
      brassMat.dispose();
      armorMat.dispose();
      sparkMat.dispose();
      streakTextures.forEach((t) => t.dispose());
      balloonMaterials.forEach((m) => m.dispose());
      metallicBalloonMaterials.forEach((m) => m.dispose());
      vinylMaterials.forEach((m) => m.dispose());
      trailMaterials.forEach((m) => m.dispose());
      ringMaterials.forEach((m) => m.dispose());
      shardMaterials.forEach((m) => m.dispose());
    },
  };
}

export function buildBalloonMesh(
  color: ColorId,
  armored: boolean,
  assets: BalloonPopSharedAssets,
): THREE.Group {
  const g = new THREE.Group();
  const mat = armored
    ? assets.metallicBalloonMaterials.get(color)!
    : assets.balloonMaterials.get(color)!;

  g.add(new THREE.Mesh(assets.balloonGeo, mat));

  const collar = new THREE.Mesh(assets.collarGeo, mat);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = -0.54;
  g.add(collar);

  const knot = new THREE.Mesh(assets.knotGeo, mat);
  knot.position.y = -0.58;
  g.add(knot);

  if (armored) {
    const band = new THREE.Mesh(assets.armorRingGeo, assets.armorMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 0.06;
    g.add(band);
  }
  return g;
}

export function buildStylizedDartInstance(
  color: ColorId,
  withTrail: boolean,
  assets: BalloonPopSharedAssets,
): StylizedDartInstance {
  const root = new THREE.Group();
  const bodySpin = new THREE.Group();
  root.add(bodySpin);

  const vinylMat = assets.vinylMaterials.get(color)!;

  const barrel = new THREE.Mesh(assets.barrelGeo, assets.brassMat);
  barrel.position.y = -0.05;
  bodySpin.add(barrel);

  const tip = new THREE.Mesh(assets.tipGeo, assets.chromeMat);
  tip.position.y = 0.73;
  bodySpin.add(tip);

  bodySpin.add(new THREE.Mesh(assets.shaftGeo, vinylMat));

  const finGroup = new THREE.Group();
  finGroup.position.y = -0.36;
  finGroup.rotation.y = Math.PI / 4;
  bodySpin.add(finGroup);
  for (let i = 0; i < 4; i++) {
    const f = new THREE.Mesh(assets.finGeo, vinylMat);
    f.rotation.y = (i * Math.PI) / 2;
    finGroup.add(f);
  }

  let sparklePoints: THREE.Points | null = null;
  let sparkleMeta: { progress: number; speed: number; radius: number; theta: number }[] | null = null;

  if (withTrail) {
    const trailGroup = new THREE.Group();
    trailGroup.position.y = -0.9;
    root.add(trailGroup);

    const streakMat = assets.trailMaterials.get(color)!;
    [0, Math.PI / 4, Math.PI / 2, (3 * Math.PI) / 4].forEach((a, idx) => {
      const p = new THREE.Mesh(assets.trailPlaneGeo, streakMat);
      p.rotation.y = a;
      if (idx % 2 === 1) p.scale.set(0.76, 0.92, 1);
      trailGroup.add(p);
    });

    const core = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: assets.sparkleTex,
        color: '#ffffff',
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.95,
      }),
    );
    core.position.set(0, -0.04, 0);
    core.scale.set(0.68, 0.68, 1);
    trailGroup.add(core);

    const sparkleCount = 24;
    const positions = new Float32Array(sparkleCount * 3);
    const colors = new Float32Array(sparkleCount * 3);
    sparkleMeta = [];
    const goldCol = new THREE.Color('#ffe58f');
    const tintCol = new THREE.Color(getBalloonHex(color));
    for (let s = 0; s < sparkleCount; s++) {
      const progress = (s / sparkleCount + (s % 5) * 0.07) % 1.0;
      const radius = 0.06 + (s % 7) * 0.038;
      const theta = s * 1.9;
      positions[s * 3] = Math.cos(theta) * radius;
      positions[s * 3 + 1] = -progress * 2.0;
      positions[s * 3 + 2] = Math.sin(theta) * radius;
      const chosen = s % 2 === 0 ? goldCol : tintCol;
      colors[s * 3] = chosen.r;
      colors[s * 3 + 1] = chosen.g;
      colors[s * 3 + 2] = chosen.b;
      sparkleMeta.push({ progress, speed: 0.45 + (s % 4) * 0.12, radius, theta });
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    pGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    sparklePoints = new THREE.Points(
      pGeo,
      new THREE.PointsMaterial({
        size: 0.24,
        map: assets.sparkleTex,
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.92,
        sizeAttenuation: true,
      }),
    );
    trailGroup.add(sparklePoints);
  }

  const updateSparkles = (simTime: number) => {
    if (!sparklePoints || !sparkleMeta) return;
    const attr = sparklePoints.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let s = 0; s < sparkleMeta.length; s++) {
      const sp = sparkleMeta[s];
      const prog = (sp.progress + simTime * sp.speed) % 1.0;
      const spread = sp.radius * (0.6 + prog * 0.75);
      const a = sp.theta + simTime * 0.85;
      attr.setXYZ(s, Math.cos(a) * spread, -prog * 2.0, Math.sin(a) * spread);
    }
    attr.needsUpdate = true;
  };

  return { root, bodySpin, updateSparkles, color };
}

export function buildQuiverMesh(
  color: ColorId,
  assets: BalloonPopSharedAssets,
): THREE.Group {
  const g = new THREE.Group();
  const vinylMat = assets.vinylMaterials.get(color)!;
  g.add(new THREE.Mesh(assets.quiverCupGeo, vinylMat));

  [
    [-0.14, 0.16, 0.05],
    [0.0, 0.0, 0.0],
    [0.14, -0.16, -0.05],
  ].forEach(([dx, rz, rx]) => {
    const d = buildStylizedDartInstance(color, false, assets);
    d.root.scale.setScalar(0.72);
    d.root.position.set(dx, 0.56, 0);
    d.root.rotation.set(Math.PI + rx, 0, rz);
    g.add(d.root);
  });

  return g;
}

export function buildPopBurstInstance(
  color: ColorId,
  assets: BalloonPopSharedAssets,
): PopBurstInstance {
  const g = new THREE.Group();
  const flashMat = new THREE.MeshBasicMaterial({
    color: '#fffbeb',
    transparent: true,
    opacity: 0.72,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const flash = new THREE.Mesh(assets.flashGeo, flashMat);
  g.add(flash);

  const ringMat = assets.ringMaterials.get(color)!;
  const ring = new THREE.Mesh(assets.ringGeo, ringMat);
  g.add(ring);

  const shardMat = assets.shardMaterials.get(color)!;
  const shards: {
    mesh: THREE.Mesh;
    vx: number;
    vy: number;
    vz: number;
    rx: number;
    ry: number;
  }[] = [];
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 + (i % 2) * 0.15;
    const spd = 1.35 + (i % 3) * 0.5;
    const m = new THREE.Mesh(assets.shardGeo, shardMat);
    g.add(m);
    shards.push({
      mesh: m,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd + 0.35,
      vz: ((i % 4) - 1.5) * 0.45,
      rx: (i % 5) * 1.4,
      ry: (i % 3) * 1.8,
    });
  }

  const sparks: { mesh: THREE.Mesh; vx: number; vy: number }[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    const m = new THREE.Mesh(assets.sparkGeo, assets.sparkMat);
    g.add(m);
    sparks.push({ mesh: m, vx: Math.cos(a) * 1.9, vy: Math.sin(a) * 1.9 });
  }

  const update = (progress: number) => {
    if (progress <= 0 || progress >= 1) {
      g.visible = false;
      return;
    }
    g.visible = true;
    const inv = 1 - progress;
    flash.scale.setScalar(0.6 + progress * 1.5);
    flashMat.opacity = Math.max(0, 1 - progress * 2.6);
    ring.scale.setScalar(0.5 + progress * 2.6);
    ringMat.opacity = inv * 0.9;
    shards.forEach((s) => {
      s.mesh.position.set(
        s.vx * progress,
        s.vy * progress - 1.15 * progress * progress,
        s.vz * progress,
      );
      s.mesh.rotation.set(s.rx * progress * 4, s.ry * progress * 4, progress * 5);
      s.mesh.scale.setScalar(Math.max(0.05, inv * 1.1));
    });
    sparks.forEach((sp) => {
      sp.mesh.position.set(sp.vx * progress, sp.vy * progress, 0.2);
      sp.mesh.rotation.z = progress * 6;
      sp.mesh.scale.setScalar(Math.max(0.05, inv * 1.2));
    });
  };

  return { group: g, age: 0, maxAge: 0.55, update };
}
