import * as THREE from 'three';
import type { ColorId } from '../../game/types';
import { TOY_PALETTE } from '../palette';

export interface ChibiAntLegRig {
  pivot: THREE.Group;
  basePos: THREE.Vector3;
  side: -1 | 1;
  phaseOffset: number;
}

export interface ChibiAntInstance {
  tiltGroup: THREE.Group;
  headingGroup: THREE.Group;
  bodyGroup: THREE.Group;
  headGroup: THREE.Group;
  carriedCube: THREE.Mesh;
  legs: ChibiAntLegRig[];
  color: ColorId;
}

export interface ChibiAntSharedAssets {
  abdomenGeo: THREE.SphereGeometry;
  thoraxGeo: THREE.SphereGeometry;
  headGeo: THREE.SphereGeometry;
  eyeGeo: THREE.SphereGeometry;
  pupilGeo: THREE.SphereGeometry;
  catchlightGeo: THREE.SphereGeometry;
  antennaTubes: THREE.TubeGeometry[];
  antennaTipGeo: THREE.SphereGeometry;
  legTubes: THREE.TubeGeometry[];
  legCapGeo: THREE.SphereGeometry;
  carriedCubeGeo: THREE.BufferGeometry;
  eyeWhiteMat: THREE.MeshPhysicalMaterial;
  pupilMat: THREE.MeshPhysicalMaterial;
  catchlightMat: THREE.MeshBasicMaterial;
  bodyMaterials: Map<ColorId, THREE.MeshPhysicalMaterial>;
  dispose: () => void;
}

interface LegSpec {
  side: -1 | 1;
  pair: 0 | 1 | 2;
  hip: THREE.Vector3;
  knee: THREE.Vector3;
  foot: THREE.Vector3;
}

const LEG_SPECS: LegSpec[] = [
  // Pair 1 (front of thorax, swept slightly forward)
  {
    side: -1,
    pair: 0,
    hip: new THREE.Vector3(-0.20, 0.46, 0.26),
    knee: new THREE.Vector3(-0.46, 0.34, 0.34),
    foot: new THREE.Vector3(-0.47, 0.065, 0.38),
  },
  {
    side: 1,
    pair: 0,
    hip: new THREE.Vector3(0.20, 0.46, 0.26),
    knee: new THREE.Vector3(0.46, 0.34, 0.34),
    foot: new THREE.Vector3(0.47, 0.065, 0.38),
  },
  // Pair 2 (rear of thorax, outward)
  {
    side: -1,
    pair: 1,
    hip: new THREE.Vector3(-0.22, 0.44, -0.04),
    knee: new THREE.Vector3(-0.50, 0.32, -0.05),
    foot: new THREE.Vector3(-0.50, 0.065, -0.05),
  },
  {
    side: 1,
    pair: 1,
    hip: new THREE.Vector3(0.22, 0.44, -0.04),
    knee: new THREE.Vector3(0.50, 0.32, -0.05),
    foot: new THREE.Vector3(0.50, 0.065, -0.05),
  },
  // Pair 3 (front-sides of abdomen, swept slightly backward)
  {
    side: -1,
    pair: 2,
    hip: new THREE.Vector3(-0.32, 0.44, -0.34),
    knee: new THREE.Vector3(-0.54, 0.32, -0.44),
    foot: new THREE.Vector3(-0.52, 0.065, -0.50),
  },
  {
    side: 1,
    pair: 2,
    hip: new THREE.Vector3(0.32, 0.44, -0.34),
    knee: new THREE.Vector3(0.54, 0.32, -0.44),
    foot: new THREE.Vector3(0.52, 0.065, -0.50),
  },
];

function createRoundedCubeGeometry(size = 0.56, radius = 0.10, segs = 6): THREE.BufferGeometry {
  const geo = new THREE.BoxGeometry(size, size, size, segs, segs, segs);
  const pos = geo.attributes.position;
  const half = size * 0.5 - radius;
  const v = new THREE.Vector3();
  const inner = new THREE.Vector3();
  const diff = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    v.fromBufferAttribute(pos, i);
    inner.set(
      Math.max(-half, Math.min(half, v.x)),
      Math.max(-half, Math.min(half, v.y)),
      Math.max(-half, Math.min(half, v.z)),
    );
    diff.subVectors(v, inner);
    const len = diff.length();
    if (len > 1e-6) {
      diff.multiplyScalar(radius / len);
      v.copy(inner).add(diff);
      pos.setXYZ(i, v.x, v.y, v.z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function getCandyHex(color: ColorId): string {
  if (color === 'dark') return '#4b4570';
  if (color === 'white') return '#e2e8f0';
  return TOY_PALETTE[color].fill;
}

/** Creates one shared pool of geometries & candy-gloss vinyl materials for all ants. */
export function createChibiAntSharedAssets(): ChibiAntSharedAssets {
  const abdomenGeo = new THREE.SphereGeometry(0.46, 28, 22);
  const thoraxGeo = new THREE.SphereGeometry(0.28, 24, 18);
  const headGeo = new THREE.SphereGeometry(0.38, 28, 22);
  const eyeGeo = new THREE.SphereGeometry(0.17, 20, 16);
  const pupilGeo = new THREE.SphereGeometry(0.09, 16, 12);
  const catchlightGeo = new THREE.SphereGeometry(0.022, 10, 8);

  const antennaTubes = ([-1, 1] as const).map((side) => {
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.14, 0.30, 0.12),
      new THREE.Vector3(side * 0.18, 0.48, 0.22),
      new THREE.Vector3(side * 0.24, 0.62, 0.36),
    ]);
    return new THREE.TubeGeometry(curve, 14, 0.05, 10, false);
  });
  const antennaTipGeo = new THREE.SphereGeometry(0.08, 14, 10);

  const legTubes = LEG_SPECS.map((cfg) => {
    const localHip = new THREE.Vector3(0, 0, 0);
    const localKnee = cfg.knee.clone().sub(cfg.hip);
    const localFoot = cfg.foot.clone().sub(cfg.hip);
    const curve = new THREE.CatmullRomCurve3([localHip, localKnee, localFoot]);
    return new THREE.TubeGeometry(curve, 14, 0.065, 10, false);
  });
  const legCapGeo = new THREE.SphereGeometry(0.065, 12, 10);
  const carriedCubeGeo = createRoundedCubeGeometry(0.54, 0.095, 6);

  const eyeWhiteMat = new THREE.MeshPhysicalMaterial({
    color: '#ffffff',
    roughness: 0.14,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const pupilMat = new THREE.MeshPhysicalMaterial({
    color: '#1b1116',
    roughness: 0.1,
    metalness: 0.0,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const catchlightMat = new THREE.MeshBasicMaterial({ color: '#ffffff' });

  const bodyMaterials = new Map<ColorId, THREE.MeshPhysicalMaterial>();
  for (const id of Object.keys(TOY_PALETTE) as ColorId[]) {
    bodyMaterials.set(
      id,
      new THREE.MeshPhysicalMaterial({
        color: new THREE.Color(getCandyHex(id)),
        roughness: 0.18,
        metalness: 0.02,
        clearcoat: 1.0,
        clearcoatRoughness: 0.12,
        reflectivity: 0.9,
      }),
    );
  }

  return {
    abdomenGeo,
    thoraxGeo,
    headGeo,
    eyeGeo,
    pupilGeo,
    catchlightGeo,
    antennaTubes,
    antennaTipGeo,
    legTubes,
    legCapGeo,
    carriedCubeGeo,
    eyeWhiteMat,
    pupilMat,
    catchlightMat,
    bodyMaterials,
    dispose: () => {
      abdomenGeo.dispose();
      thoraxGeo.dispose();
      headGeo.dispose();
      eyeGeo.dispose();
      pupilGeo.dispose();
      catchlightGeo.dispose();
      antennaTubes.forEach((g) => g.dispose());
      antennaTipGeo.dispose();
      legTubes.forEach((g) => g.dispose());
      legCapGeo.dispose();
      carriedCubeGeo.dispose();
      eyeWhiteMat.dispose();
      pupilMat.dispose();
      catchlightMat.dispose();
      bodyMaterials.forEach((m) => m.dispose());
    },
  };
}

/**
 * Instantiates a 3D Chibi Vinyl Ant (`1.0w × 2.0l` grid units) with:
 * - Abdomen 0.92 (1.0435x Z), Thorax 0.56, Head 0.76
 * - Raised top-visible pupils + catchlights on 0.34 bulging white eyes
 * - Cozy low belly + gently swept 0.13 macaroni legs
 */
export function buildChibiAntInstance(
  color: ColorId,
  assets: ChibiAntSharedAssets,
): ChibiAntInstance {
  const bodyMat = assets.bodyMaterials.get(color)!;

  const tiltGroup = new THREE.Group();
  // Tilted ~74° from horizontal so top-down board view shows both 1×2 footprint and bulging eyes/legs
  tiltGroup.rotation.x = Math.PI / 2 - 0.28;

  const headingGroup = new THREE.Group();
  tiltGroup.add(headingGroup);

  const bodyGroup = new THREE.Group();
  headingGroup.add(bodyGroup);

  // A. Abdomen (D = 0.92, length 0.96, centered at z = -0.52, cozy low y = 0.56)
  const abdomenMesh = new THREE.Mesh(assets.abdomenGeo, bodyMat);
  abdomenMesh.scale.set(1.0, 1.0, 1.0435);
  abdomenMesh.position.set(0, 0.56, -0.52);
  bodyGroup.add(abdomenMesh);

  // B. Thorax (D = 0.56, centered at z = +0.08, y = 0.54)
  const thoraxMesh = new THREE.Mesh(assets.thoraxGeo, bodyMat);
  thoraxMesh.position.set(0, 0.54, 0.08);
  bodyGroup.add(thoraxMesh);

  // C. Head (D = 0.76, centered at z = +0.62, y = 0.62)
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.62, 0.62);
  bodyGroup.add(headGroup);

  const headMesh = new THREE.Mesh(assets.headGeo, bodyMat);
  headGroup.add(headMesh);

  // D. Eyes (D = 0.34 white spheres + raised top-visible D = 0.18 pupils + catchlights)
  ([-1, 1] as const).forEach((side) => {
    const eyeHolder = new THREE.Group();
    eyeHolder.position.set(side * 0.28, 0.16, 0.10);
    headGroup.add(eyeHolder);

    const eyeMesh = new THREE.Mesh(assets.eyeGeo, assets.eyeWhiteMat);
    eyeHolder.add(eyeMesh);

    const pupilMesh = new THREE.Mesh(assets.pupilGeo, assets.pupilMat);
    pupilMesh.position.set(side * 0.062, 0.058, 0.095);
    pupilMesh.scale.set(0.95, 1.05, 0.68);
    pupilMesh.lookAt(side * 0.45, 0.38, 0.78);
    eyeHolder.add(pupilMesh);

    const glint = new THREE.Mesh(assets.catchlightGeo, assets.catchlightMat);
    glint.position.set(side * 0.056 - 0.015, 0.094, 0.128);
    eyeHolder.add(glint);
  });

  // E. Antennae (short thick rounded tubes + 0.16 tips)
  ([-1, 1] as const).forEach((side, idx) => {
    const antennaMesh = new THREE.Mesh(assets.antennaTubes[idx], bodyMat);
    headGroup.add(antennaMesh);

    const tipMesh = new THREE.Mesh(assets.antennaTipGeo, bodyMat);
    tipMesh.position.set(side * 0.24, 0.62, 0.36);
    headGroup.add(tipMesh);
  });

  // F. Carried glossy candy cube (visible on return trip)
  const carriedCube = new THREE.Mesh(assets.carriedCubeGeo, bodyMat);
  carriedCube.position.set(0, 0.96, -0.06);
  carriedCube.visible = false;
  bodyGroup.add(carriedCube);

  // G. Six thick macaroni legs
  const legs: ChibiAntLegRig[] = LEG_SPECS.map((cfg, idx) => {
    const legPivot = new THREE.Group();
    legPivot.position.copy(cfg.hip);
    headingGroup.add(legPivot);

    const legMesh = new THREE.Mesh(assets.legTubes[idx], bodyMat);
    legPivot.add(legMesh);

    const hipCap = new THREE.Mesh(assets.legCapGeo, bodyMat);
    legPivot.add(hipCap);

    const footCap = new THREE.Mesh(assets.legCapGeo, bodyMat);
    footCap.position.copy(cfg.foot).sub(cfg.hip);
    legPivot.add(footCap);

    const isGroupA =
      (cfg.pair % 2 === 0 && cfg.side === -1) ||
      (cfg.pair % 2 === 1 && cfg.side === 1);

    return {
      pivot: legPivot,
      basePos: cfg.hip.clone(),
      side: cfg.side,
      phaseOffset: isGroupA ? 0 : Math.PI,
    };
  });

  return {
    tiltGroup,
    headingGroup,
    bodyGroup,
    headGroup,
    carriedCube,
    legs,
    color,
  };
}

/** Updates alternating tripod gait (±0.16 rad stride) + gentle body bob. */
export function applyChibiWalkPose(
  ant: ChibiAntInstance,
  walkPhase: number,
  isWalking: boolean,
): void {
  if (!isWalking) {
    ant.bodyGroup.position.y = 0;
    ant.headGroup.rotation.set(0, 0, 0);
    for (const leg of ant.legs) {
      leg.pivot.rotation.set(0, 0, 0);
      leg.pivot.position.y = leg.basePos.y;
    }
    return;
  }

  ant.bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.028;
  ant.headGroup.rotation.x = Math.sin(walkPhase * 2) * 0.032;
  ant.headGroup.rotation.z = Math.cos(walkPhase) * 0.026;

  for (const leg of ant.legs) {
    const cycle = walkPhase + leg.phaseOffset;
    const stride = Math.sin(cycle);
    const lift = Math.max(0, Math.cos(cycle));
    leg.pivot.rotation.y = stride * 0.16;
    leg.pivot.rotation.z = -leg.side * lift * 0.15;
    leg.pivot.position.y = leg.basePos.y + lift * 0.032;
  }
}
