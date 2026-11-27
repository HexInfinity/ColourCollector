import * as THREE from 'three';
import type { ColorId } from '../../game/types';
import { TOY_PALETTE } from '../palette';

export interface ChibiBeeWingRig {
  pivot: THREE.Group;
  side: -1 | 1;
  isForewing: boolean;
  basePitch: number;
  baseYaw: number;
  baseRoll: number;
}

export interface ChibiBeeInstance {
  tiltGroup: THREE.Group;
  headingGroup: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  pollenCollar: THREE.Mesh;
  wings: ChibiBeeWingRig[];
  color: ColorId;
}

export interface ChibiBeeSharedAssets {
  abdomenGeo: THREE.SphereGeometry;
  stingerGeo: THREE.ConeGeometry;
  thoraxGeo: THREE.SphereGeometry;
  pollenCollarGeo: THREE.TorusGeometry;
  headGeo: THREE.SphereGeometry;
  eyeGeo: THREE.SphereGeometry;
  pupilGeo: THREE.SphereGeometry;
  catchlightGeo: THREE.SphereGeometry;
  blushGeo: THREE.SphereGeometry;
  antennaTubes: THREE.TubeGeometry[];
  antennaTipGeo: THREE.SphereGeometry;
  forewingGeo: THREE.BufferGeometry;
  hindwingGeo: THREE.BufferGeometry;
  legTubes: THREE.TubeGeometry[];
  legCapGeo: THREE.SphereGeometry;
  petalGeo: THREE.SphereGeometry;
  flowerCenterGeo: THREE.SphereGeometry;
  iceCapGeo: THREE.BoxGeometry;
  abdomenTex: THREE.CanvasTexture;
  honeyMat: THREE.MeshPhysicalMaterial;
  stripedAbdomenMat: THREE.MeshPhysicalMaterial;
  charcoalCollarMat: THREE.MeshPhysicalMaterial;
  charcoalGlossMat: THREE.MeshPhysicalMaterial;
  eyeWhiteMat: THREE.MeshPhysicalMaterial;
  pupilMat: THREE.MeshPhysicalMaterial;
  catchlightMat: THREE.MeshBasicMaterial;
  blushMat: THREE.MeshPhysicalMaterial;
  wingMat: THREE.MeshPhysicalMaterial;
  flowerGoldCenterMat: THREE.MeshPhysicalMaterial;
  flowerOrangeCenterMat: THREE.MeshPhysicalMaterial;
  iceCrystalMat: THREE.MeshPhysicalMaterial;
  colorMaterials: Map<ColorId, THREE.MeshPhysicalMaterial>;
  dispose: () => void;
}

const BEE_LEG_SPECS: [ -1 | 1, [number, number, number], [number, number, number], [number, number, number] ][] = [
  [-1, [-0.16, 0.44, 0.25], [-0.27, 0.31, 0.22], [-0.24, 0.195, 0.17]],
  [ 1, [ 0.16, 0.44, 0.25], [ 0.27, 0.31, 0.22], [ 0.24, 0.195, 0.17]],
  [-1, [-0.19, 0.43, 0.05], [-0.31, 0.30, 0.01], [-0.28, 0.195,-0.04]],
  [ 1, [ 0.19, 0.43, 0.05], [ 0.31, 0.30, 0.01], [ 0.28, 0.195,-0.04]],
  [-1, [-0.23, 0.43,-0.16], [-0.35, 0.30,-0.22], [-0.31, 0.195,-0.27]],
  [ 1, [ 0.23, 0.43,-0.16], [ 0.35, 0.30,-0.22], [ 0.31, 0.195,-0.27]],
];

function createBeeAbdomenTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#FFC800';
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = '#241C18';
  for (const [yStart, yEnd] of [
    [0.28, 0.43],
    [0.56, 0.71],
    [0.84, 1.0],
  ]) {
    ctx.fillRect(0, Math.round(yStart * size), size, Math.round((yEnd - yStart) * size));
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPaddleWingGeometry(length: number, maxWidth: number, thickness: number): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.bezierCurveTo(length * 0.25, maxWidth * 0.58, length * 0.78, maxWidth * 0.64, length, 0);
  shape.bezierCurveTo(length * 0.78, -maxWidth * 0.64, length * 0.25, -maxWidth * 0.58, 0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    steps: 1,
    depth: thickness,
    bevelEnabled: true,
    bevelThickness: thickness * 0.65,
    bevelSize: thickness * 0.65,
    bevelSegments: 3,
    curveSegments: 16,
  });
  geo.translate(0, 0, -thickness * 0.5);
  geo.rotateX(-Math.PI / 2);
  return geo;
}

function getFlowerCandyHex(color: ColorId): string {
  if (color === 'dark') return '#4b4570';
  if (color === 'white') return '#e2e8f0';
  return TOY_PALETTE[color].fill;
}

export function createChibiBeeSharedAssets(): ChibiBeeSharedAssets {
  const abdomenGeo = new THREE.SphereGeometry(0.48, 26, 20);
  abdomenGeo.rotateX(Math.PI / 2);
  const stingerGeo = new THREE.ConeGeometry(0.068, 0.14, 14);
  stingerGeo.rotateX(-Math.PI / 2);
  const thoraxGeo = new THREE.SphereGeometry(0.32, 22, 16);
  const pollenCollarGeo = new THREE.TorusGeometry(0.28, 0.065, 10, 22);
  const headGeo = new THREE.SphereGeometry(0.39, 26, 20);
  const eyeGeo = new THREE.SphereGeometry(0.175, 18, 14);
  const pupilGeo = new THREE.SphereGeometry(0.095, 16, 12);
  const catchlightGeo = new THREE.SphereGeometry(0.022, 10, 8);
  const blushGeo = new THREE.SphereGeometry(0.068, 12, 10);

  const antennaTubes = ([-1, 1] as const).map((side) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.14, 0.31, 0.13),
      new THREE.Vector3(side * 0.19, 0.49, 0.24),
      new THREE.Vector3(side * 0.25, 0.62, 0.37),
    ]);
    return new THREE.TubeGeometry(curve, 12, 0.045, 8, false);
  });
  const antennaTipGeo = new THREE.SphereGeometry(0.07, 12, 10);

  const forewingGeo = createPaddleWingGeometry(0.68, 0.36, 0.024);
  const hindwingGeo = createPaddleWingGeometry(0.46, 0.26, 0.02);

  const legTubes = BEE_LEG_SPECS.map(([, h, k, f]) => {
    const hv = new THREE.Vector3(...h);
    const kv = new THREE.Vector3(...k).sub(hv);
    const fv = new THREE.Vector3(...f).sub(hv);
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(), kv, fv]), 10, 0.055, 8, false);
  });
  const legCapGeo = new THREE.SphereGeometry(0.055, 10, 8);

  const petalGeo = new THREE.SphereGeometry(0.21, 16, 12);
  const flowerCenterGeo = new THREE.SphereGeometry(0.19, 16, 12);
  const iceCapGeo = new THREE.BoxGeometry(0.88, 0.38, 0.88);

  const abdomenTex = createBeeAbdomenTexture();
  const honeyMat = new THREE.MeshPhysicalMaterial({
    color: '#FFC800', roughness: 0.18, metalness: 0.02, clearcoat: 1.0, clearcoatRoughness: 0.08,
  });
  const stripedAbdomenMat = new THREE.MeshPhysicalMaterial({
    map: abdomenTex, roughness: 0.18, metalness: 0.02, clearcoat: 1.0, clearcoatRoughness: 0.08,
  });
  const charcoalCollarMat = new THREE.MeshPhysicalMaterial({
    color: '#241C18', roughness: 0.26, metalness: 0.02, clearcoat: 0.65, clearcoatRoughness: 0.16,
  });
  const charcoalGlossMat = new THREE.MeshPhysicalMaterial({
    color: '#241C18', roughness: 0.18, metalness: 0.02, clearcoat: 1.0, clearcoatRoughness: 0.09,
  });
  const eyeWhiteMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff', roughness: 0.12, clearcoat: 1.0, clearcoatRoughness: 0.08,
  });
  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: '#1b1116', roughness: 0.1, clearcoat: 1.0, clearcoatRoughness: 0.06,
  });
  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });
  const blushMat = new THREE.MeshPhysicalMaterial({
    color: '#FF8A65', roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.25,
  });
  const wingMat = new THREE.MeshPhysicalMaterial({
    color: '#E8F6FF', emissive: '#bae6fd', emissiveIntensity: 0.1,
    roughness: 0.12, transparent: true, opacity: 0.76, clearcoat: 1.0,
    clearcoatRoughness: 0.06, side: THREE.DoubleSide, depthWrite: false,
  });
  const flowerGoldCenterMat = new THREE.MeshPhysicalMaterial({
    color: '#ffd426', roughness: 0.18, metalness: 0.02, clearcoat: 1.0, clearcoatRoughness: 0.1,
  });
  const flowerOrangeCenterMat = new THREE.MeshPhysicalMaterial({
    color: '#ff8811', roughness: 0.18, metalness: 0.02, clearcoat: 1.0, clearcoatRoughness: 0.1,
  });
  const iceCrystalMat = new THREE.MeshPhysicalMaterial({
    color: '#bae6fd', roughness: 0.15, transparent: true, opacity: 0.46, clearcoat: 1.0,
  });

  const colorMaterials = new Map<ColorId, THREE.MeshPhysicalMaterial>();
  for (const id of Object.keys(TOY_PALETTE) as ColorId[]) {
    colorMaterials.set(
      id,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(getFlowerCandyHex(id)),
        roughness: 0.2,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        reflectivity: 0.88,
      }),
    );
  }

  return {
    abdomenGeo,
    stingerGeo,
    thoraxGeo,
    pollenCollarGeo,
    headGeo,
    eyeGeo,
    pupilGeo,
    catchlightGeo,
    blushGeo,
    antennaTubes,
    antennaTipGeo,
    forewingGeo,
    hindwingGeo,
    legTubes,
    legCapGeo,
    petalGeo,
    flowerCenterGeo,
    iceCapGeo,
    abdomenTex,
    honeyMat,
    stripedAbdomenMat,
    charcoalCollarMat,
    charcoalGlossMat,
    eyeWhiteMat,
    pupilMat,
    catchlightMat,
    blushMat,
    wingMat,
    flowerGoldCenterMat,
    flowerOrangeCenterMat,
    iceCrystalMat,
    colorMaterials,
    dispose: () => {
      abdomenGeo.dispose();
      stingerGeo.dispose();
      thoraxGeo.dispose();
      pollenCollarGeo.dispose();
      headGeo.dispose();
      eyeGeo.dispose();
      pupilGeo.dispose();
      catchlightGeo.dispose();
      blushGeo.dispose();
      antennaTubes.forEach((g) => g.dispose());
      antennaTipGeo.dispose();
      forewingGeo.dispose();
      hindwingGeo.dispose();
      legTubes.forEach((g) => g.dispose());
      legCapGeo.dispose();
      petalGeo.dispose();
      flowerCenterGeo.dispose();
      iceCapGeo.dispose();
      abdomenTex.dispose();
      honeyMat.dispose();
      stripedAbdomenMat.dispose();
      charcoalCollarMat.dispose();
      charcoalGlossMat.dispose();
      eyeWhiteMat.dispose();
      pupilMat.dispose();
      catchlightMat.dispose();
      blushMat.dispose();
      wingMat.dispose();
      flowerGoldCenterMat.dispose();
      flowerOrangeCenterMat.dispose();
      iceCrystalMat.dispose();
      colorMaterials.forEach((m) => m.dispose());
    },
  };
}

export function buildChibiBeeInstance(
  color: ColorId,
  assets: ChibiBeeSharedAssets,
): ChibiBeeInstance {
  const pollenMat = assets.colorMaterials.get(color)!;

  const tiltGroup = new THREE.Group();
  tiltGroup.rotation.x = Math.PI / 2 - 0.28;

  const headingGroup = new THREE.Group();
  tiltGroup.add(headingGroup);

  const bodyGroup = new THREE.Group();
  headingGroup.add(bodyGroup);

  const abdMesh = new THREE.Mesh(assets.abdomenGeo, assets.stripedAbdomenMat);
  abdMesh.scale.set(1.0, 1.0, 1.06 / 0.96);
  abdMesh.position.set(0, 0.58, -0.47);
  bodyGroup.add(abdMesh);

  const stinger = new THREE.Mesh(assets.stingerGeo, assets.charcoalGlossMat);
  stinger.position.set(0, 0.56, -1.0);
  bodyGroup.add(stinger);

  const thoraxMesh = new THREE.Mesh(assets.thoraxGeo, assets.charcoalCollarMat);
  thoraxMesh.position.set(0, 0.58, 0.12);
  bodyGroup.add(thoraxMesh);

  const pollenCollar = new THREE.Mesh(assets.pollenCollarGeo, pollenMat);
  pollenCollar.position.set(0, 0.61, 0.32);
  pollenCollar.rotation.x = 0.28;
  pollenCollar.visible = false;
  bodyGroup.add(pollenCollar);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.65, 0.61);
  bodyGroup.add(headGroup);

  headGroup.add(new THREE.Mesh(assets.headGeo, assets.honeyMat));

  ([-1, 1] as const).forEach((side) => {
    const eyeHolder = new THREE.Group();
    eyeHolder.position.set(side * 0.28, 0.18, 0.11);
    headGroup.add(eyeHolder);

    eyeHolder.add(new THREE.Mesh(assets.eyeGeo, assets.eyeWhiteMat));

    const pupil = new THREE.Mesh(assets.pupilGeo, assets.pupilMat);
    pupil.position.set(side * 0.06, 0.058, 0.098);
    pupil.scale.set(0.96, 1.05, 0.66);
    pupil.lookAt(side * 0.42, 0.36, 0.8);
    eyeHolder.add(pupil);

    const glint = new THREE.Mesh(assets.catchlightGeo, assets.catchlightMat);
    glint.position.set(side * 0.056 - 0.015, 0.096, 0.13);
    eyeHolder.add(glint);

    const blush = new THREE.Mesh(assets.blushGeo, assets.blushMat);
    blush.position.set(side * 0.285, -0.025, 0.235);
    blush.scale.set(1.15, 0.72, 0.55);
    headGroup.add(blush);
  });

  ([-1, 1] as const).forEach((side, idx) => {
    headGroup.add(new THREE.Mesh(assets.antennaTubes[idx], assets.charcoalGlossMat));
    const tip = new THREE.Mesh(assets.antennaTipGeo, assets.charcoalGlossMat);
    tip.position.set(side * 0.25, 0.62, 0.37);
    headGroup.add(tip);
  });

  const wings: ChibiBeeWingRig[] = [];
  ([-1, 1] as const).forEach((side) => {
    const forePivot = new THREE.Group();
    forePivot.position.set(side * 0.11, 0.88, 0.14);
    bodyGroup.add(forePivot);
    const foreMesh = new THREE.Mesh(assets.forewingGeo, assets.wingMat);
    if (side === -1) foreMesh.scale.x = -1;
    forePivot.add(foreMesh);
    forePivot.rotation.set(0.14, -side * 0.45, side * 0.48);
    wings.push({ pivot: forePivot, side, isForewing: true, basePitch: 0.14, baseYaw: -side * 0.45, baseRoll: side * 0.48 });

    const hindPivot = new THREE.Group();
    hindPivot.position.set(side * 0.12, 0.84, 0.01);
    bodyGroup.add(hindPivot);
    const hindMesh = new THREE.Mesh(assets.hindwingGeo, assets.wingMat);
    if (side === -1) hindMesh.scale.x = -1;
    hindPivot.add(hindMesh);
    hindPivot.rotation.set(0.18, -side * 0.72, side * 0.34);
    wings.push({ pivot: hindPivot, side, isForewing: false, basePitch: 0.18, baseYaw: -side * 0.72, baseRoll: side * 0.34 });
  });

  BEE_LEG_SPECS.forEach(([, h, , f], idx) => {
    const hv = new THREE.Vector3(...h);
    const fv = new THREE.Vector3(...f).sub(hv);
    const pivot = new THREE.Group();
    pivot.position.copy(hv);
    bodyGroup.add(pivot);
    pivot.add(new THREE.Mesh(assets.legTubes[idx], assets.charcoalGlossMat));
    pivot.add(new THREE.Mesh(assets.legCapGeo, assets.charcoalGlossMat));
    const fc = new THREE.Mesh(assets.legCapGeo, assets.charcoalGlossMat);
    fc.position.copy(fv);
    pivot.add(fc);
  });

  return {
    tiltGroup,
    headingGroup,
    bodyGroup,
    headGroup,
    pollenCollar,
    wings,
    color,
  };
}

export function applyChibiBeeFlight(
  bee: ChibiBeeInstance,
  timeSec: number,
  isFlying: boolean,
): void {
  if (!isFlying) {
    bee.bodyGroup.position.y = 0.08;
    bee.bodyGroup.rotation.x = 0.04;
    for (const w of bee.wings) {
      w.pivot.rotation.set(w.basePitch, w.baseYaw, w.baseRoll);
    }
    return;
  }
  bee.bodyGroup.position.y = 0.16 + Math.sin(timeSec * 3.2) * 0.042;
  bee.bodyGroup.rotation.x = 0.06 + Math.cos(timeSec * 3.2) * 0.025;
  for (const w of bee.wings) {
    const flap = Math.sin(timeSec * 38.0 + (w.isForewing ? 0 : -0.35)) * 0.48;
    w.pivot.rotation.y = w.baseYaw + w.side * flap * 0.22;
    w.pivot.rotation.z = w.baseRoll + w.side * flap;
    w.pivot.rotation.x = w.basePitch + flap * 0.1;
  }
}

export function buildChibiFlowerMesh(
  color: ColorId,
  frozen: boolean,
  assets: ChibiBeeSharedAssets,
): THREE.Group {
  const group = new THREE.Group();
  group.rotation.x = Math.PI / 2 - 0.28;

  const petalMat = assets.colorMaterials.get(color)!;
  const centerMat =
    color === 'yellow' ? assets.flowerOrangeCenterMat : assets.flowerGoldCenterMat;

  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 6;
    const p = new THREE.Mesh(assets.petalGeo, petalMat);
    p.scale.set(1.02, 0.62, 1.08);
    p.position.set(Math.cos(a) * 0.255, 0.14, Math.sin(a) * 0.255);
    p.rotation.y = -a;
    group.add(p);
  }

  const centerDome = new THREE.Mesh(assets.flowerCenterGeo, centerMat);
  centerDome.scale.set(1.0, 0.72, 1.0);
  centerDome.position.y = 0.2;
  group.add(centerDome);

  if (frozen) {
    const ice = new THREE.Mesh(assets.iceCapGeo, assets.iceCrystalMat);
    ice.position.y = 0.18;
    group.add(ice);
  }

  return group;
}
