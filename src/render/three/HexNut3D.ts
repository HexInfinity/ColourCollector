import * as THREE from 'three';

export type NutIconId =
  | 'sun'
  | 'heart'
  | 'clover'
  | 'crown'
  | 'sparkCrown'
  | 'diamond'
  | 'bolt'
  | 'drop'
  | 'moon'
  | 'star'
  | 'spade'
  | 'snowflake'
  | 'question'
  | 'none';

export interface HexNutParams {
  /** Base hex colour for the nut finish (e.g. '#ef3b42') */
  color: string;
  /** Embossed/debossed geometric icon on the +Z front center facet */
  icon?: NutIconId;
  /** Mystery grey metallic satin finish */
  mystery?: boolean;
  /** Solid closed-top cap used on the locked stub bolt */
  closedCap?: boolean;
}

export const NUT_HEIGHT = 1.34;
export const NUT_STACK_STEP = 1.34;
export const NUT_APOTHEM = 0.866;
export const NUT_BORE_RADIUS = 0.50;

interface IconTextureBundle {
  normalMap: THREE.CanvasTexture;
  cavityMap: THREE.CanvasTexture;
  alphaMap: THREE.CanvasTexture;
}

let cachedOpenGeo: THREE.BufferGeometry | null = null;
let cachedCapGeo: THREE.BufferGeometry | null = null;
let cachedBoreGeo: THREE.BufferGeometry | null = null;
let cachedPlaneGeo: THREE.PlaneGeometry | null = null;
let cachedBoreMat: THREE.MeshStandardMaterial | null = null;

const materialCache = new Map<string, THREE.MeshPhysicalMaterial>();
const stampMaterialCache = new Map<string, THREE.MeshPhysicalMaterial>();
const iconTextureCache = new Map<NutIconId, IconTextureBundle>();

interface HexPerimSample {
  x: number;
  z: number;
  rho: number;
}

function buildRoundedHexPerimeter(mFlat = 8, mArc = 5): HexPerimSample[] {
  const filletR = 0.042;
  const apothemIn = NUT_APOTHEM - filletR;
  const rIn = apothemIn / Math.cos(Math.PI / 6);
  const samples: HexPerimSample[] = [];

  for (let side = 0; side < 6; side++) {
    // Corner vertex k before edge `side` sits at 120 deg - side*60 deg so side=0 faces +Z (-x -> +x)
    const aStart = ((120 - side * 60) * Math.PI) / 180;
    const aEnd = ((60 - side * 60) * Math.PI) / 180;
    const nAngle = ((90 - side * 60) * Math.PI) / 180;
    const nx = Math.cos(nAngle);
    const nz = Math.sin(nAngle);

    const cx0 = rIn * Math.cos(aStart) + nx * filletR;
    const cz0 = rIn * Math.sin(aStart) + nz * filletR;
    const cx1 = rIn * Math.cos(aEnd) + nx * filletR;
    const cz1 = rIn * Math.sin(aEnd) + nz * filletR;

    for (let i = 0; i < mFlat; i++) {
      const t = i / mFlat;
      const x = cx0 + (cx1 - cx0) * t;
      const z = cz0 + (cz1 - cz0) * t;
      samples.push({ x, z, rho: Math.hypot(x, z) });
    }

    // Smooth 60-deg circular corner fillet around corner vertex at aEnd
    const vx = rIn * Math.cos(aEnd);
    const vz = rIn * Math.sin(aEnd);
    const nNextAngle = ((30 - side * 60) * Math.PI) / 180;
    for (let j = 0; j < mArc; j++) {
      const u = j / mArc;
      const theta = nAngle + (nNextAngle - nAngle) * u;
      const x = vx + Math.cos(theta) * filletR;
      const z = vz + Math.sin(theta) * filletR;
      samples.push({ x, z, rho: Math.hypot(x, z) });
    }
  }

  return samples;
}

/**
 * Builds CNC-chamfered & corner-filleted ISO hex nut geometry with revolved conical
 * top/bottom bevels (creating the authentic arched hex facets) and baked cavity AO.
 */
function buildHexNutGeometry(closedCap: boolean): THREE.BufferGeometry {
  const perim = buildRoundedHexPerimeter(8, 5);
  const segCount = perim.length;
  const halfH = NUT_HEIGHT * 0.5;
  const chamferRadius = 0.725;
  const topInnerCrown = closedCap ? 0.56 : 0.565;
  const chamferSlope = 0.92;

  interface RingSpec {
    weightToOuter: number | null;
    fixedRho: number;
    yFn: (drop: number) => number;
    ao: number;
    breakAfter?: boolean;
  }

  const rings: RingSpec[] = [];

  // Bottom bore & contact flat (dark contact seam + creased break into lower chamfer)
  if (closedCap) {
    rings.push({ weightToOuter: null, fixedRho: 0.0, yFn: () => -halfH, ao: 0.22 });
  } else {
    rings.push({ weightToOuter: null, fixedRho: NUT_BORE_RADIUS, yFn: () => -halfH + 0.055, ao: 0.44 });
    rings.push({ weightToOuter: null, fixedRho: 0.545, yFn: () => -halfH, ao: 0.24 });
  }
  rings.push({ weightToOuter: null, fixedRho: chamferRadius - 0.04, yFn: () => -halfH, ao: 0.18, breakAfter: true });

  // Lower conical chamfer (deep shaded underside separating stacked nuts)
  rings.push({ weightToOuter: null, fixedRho: chamferRadius - 0.04, yFn: () => -halfH, ao: 0.26 });
  rings.push({ weightToOuter: 0.28, fixedRho: 0, yFn: (d) => -halfH + d * 0.16, ao: 0.28 });
  rings.push({ weightToOuter: 0.74, fixedRho: 0, yFn: (d) => -halfH + d * 0.64, ao: 0.30 });
  rings.push({ weightToOuter: 1.0, fixedRho: 0, yFn: (d) => -halfH + d + 0.022, ao: 0.32, breakAfter: true });

  // Planar vertical hex facets (creased at top/bottom arches so ny = 0 stays crisp)
  rings.push({ weightToOuter: 1.0, fixedRho: 0, yFn: (d) => -halfH + d + 0.022, ao: 0.74 });
  rings.push({ weightToOuter: 1.0, fixedRho: 0, yFn: () => -0.22, ao: 0.86 });
  rings.push({ weightToOuter: 1.0, fixedRho: 0, yFn: () => 0.22, ao: 0.95 });
  rings.push({ weightToOuter: 1.0, fixedRho: 0, yFn: (d) => halfH - d - 0.022, ao: 1.0, breakAfter: true });

  // Upper conical chamfer arch (catches crisp top-left bevel specular)
  rings.push({ weightToOuter: 1.0, fixedRho: 0, yFn: (d) => halfH - d - 0.022, ao: 1.05 });
  rings.push({ weightToOuter: 0.74, fixedRho: 0, yFn: (d) => halfH - d * 0.64, ao: 1.07 });
  rings.push({ weightToOuter: 0.28, fixedRho: 0, yFn: (d) => halfH - d * 0.16, ao: 1.08 });
  rings.push({ weightToOuter: null, fixedRho: chamferRadius - 0.038, yFn: () => halfH, ao: 1.09, breakAfter: true });

  // Planar top crown table (pure upward (0,+1,0) normal for bright top face contrast)
  rings.push({ weightToOuter: null, fixedRho: chamferRadius - 0.038, yFn: () => halfH, ao: 1.14 });
  if (closedCap) {
    rings.push({ weightToOuter: null, fixedRho: topInnerCrown, yFn: () => halfH, ao: 1.14 });
    rings.push({ weightToOuter: null, fixedRho: 0.001, yFn: () => halfH, ao: 1.14 });
  } else {
    rings.push({ weightToOuter: null, fixedRho: topInnerCrown, yFn: () => halfH, ao: 1.14, breakAfter: true });
    // Countersink shoulder dropping cleanly into deep dark metallic internal thread collar
    rings.push({ weightToOuter: null, fixedRho: topInnerCrown, yFn: () => halfH, ao: 0.78 });
    rings.push({ weightToOuter: null, fixedRho: 0.535, yFn: () => halfH - 0.018, ao: 0.72 });
    rings.push({ weightToOuter: null, fixedRho: NUT_BORE_RADIUS + 0.006, yFn: () => halfH - 0.095, ao: 0.34 });
  }

  const ringLen = segCount + 1;
  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];

  for (const ring of rings) {
    for (let s = 0; s <= segCount; s++) {
      const sample = perim[s % segCount];
      const drop = Math.max(0.06, (sample.rho - chamferRadius) * chamferSlope);
      const y = ring.yFn(drop);

      let targetRho: number;
      if (ring.weightToOuter === null) {
        targetRho = ring.fixedRho;
      } else {
        targetRho =
          (chamferRadius - 0.04) +
          (sample.rho - (chamferRadius - 0.04)) * ring.weightToOuter;
      }

      const scale = sample.rho > 1e-6 ? targetRho / sample.rho : 0;
      positions.push(sample.x * scale, y, sample.z * scale);
      colors.push(ring.ao, ring.ao, ring.ao);
    }
  }

  for (let r = 0; r < rings.length - 1; r++) {
    if (rings[r].breakAfter) continue;
    const rowA = r * ringLen;
    const rowB = (r + 1) * ringLen;
    for (let s = 0; s < segCount; s++) {
      const bl = rowA + s;
      const br = rowA + s + 1;
      const tl = rowB + s;
      const tr = rowB + s + 1;
      indices.push(bl, br, tr);
      indices.push(bl, tr, tl);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function getHexNutGeometry(closedCap: boolean): THREE.BufferGeometry {
  if (closedCap) {
    if (!cachedCapGeo) cachedCapGeo = buildHexNutGeometry(true);
    return cachedCapGeo;
  }
  if (!cachedOpenGeo) cachedOpenGeo = buildHexNutGeometry(false);
  return cachedOpenGeo;
}

/**
 * Metallic internal thread collar visible inside the countersunk top bore of open nuts.
 */
function getInnerThreadedBoreGeometry(): THREE.BufferGeometry {
  if (cachedBoreGeo) return cachedBoreGeo;

  const radSegs = 48;
  const ySegs = 28;
  const rBase = NUT_BORE_RADIUS + 0.01;
  const halfH = NUT_HEIGHT * 0.5;
  const yTop = halfH - 0.068;
  const yBot = -halfH + 0.06;

  const positions: number[] = [];
  const colors: number[] = [];
  const indices: number[] = [];
  const rowLen = radSegs + 1;

  for (let iy = 0; iy <= ySegs; iy++) {
    const ty = iy / ySegs;
    const y = yBot + (yTop - yBot) * ty;
    const groove = Math.sin(ty * Math.PI * 10);
    const r = rBase + groove * 0.016;
    const shade = 0.56 + 0.36 * (groove * 0.5 + 0.5) * (0.5 + 0.5 * ty);

    for (let ir = 0; ir <= radSegs; ir++) {
      const a = (ir / radSegs) * Math.PI * 2;
      positions.push(Math.cos(a) * r, y, Math.sin(a) * r);
      colors.push(shade, shade, shade);
    }
  }

  // Flip triangle winding so normals face INWARD toward the bolt shaft
  for (let iy = 0; iy < ySegs; iy++) {
    const r0 = iy * rowLen;
    const r1 = (iy + 1) * rowLen;
    for (let ir = 0; ir < radSegs; ir++) {
      const a = r0 + ir;
      const b = r0 + ir + 1;
      const c = r1 + ir;
      const d = r1 + ir + 1;
      indices.push(a, d, b);
      indices.push(a, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  cachedBoreGeo = geo;
  return geo;
}

function getInnerBoreMaterial(): THREE.MeshStandardMaterial {
  if (!cachedBoreMat) {
    cachedBoreMat = new THREE.MeshStandardMaterial({
      color: 0x3b4454,
      metalness: 0.86,
      roughness: 0.34,
      envMapIntensity: 0.95,
      vertexColors: true,
    });
  }
  return cachedBoreMat;
}

function drawVectorIconShape(ctx: CanvasRenderingContext2D, icon: NutIconId, size: number): void {
  const cx = size * 0.5;
  const cy = size * 0.5;
  const r = size * 0.32;
  ctx.fillStyle = '#ffffff';
  ctx.strokeStyle = '#ffffff';
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  switch (icon) {
    case 'sun': {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.44, 0, Math.PI * 2);
      ctx.fill();
      ctx.lineWidth = size * 0.036;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
      ctx.stroke();
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI * 2) / 8;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * r * 0.98, cy + Math.sin(a) * r * 0.98);
        ctx.lineTo(cx + Math.cos(a - 0.16) * r * 0.68, cy + Math.sin(a - 0.16) * r * 0.68);
        ctx.lineTo(cx + Math.cos(a + 0.16) * r * 0.68, cy + Math.sin(a + 0.16) * r * 0.68);
        ctx.closePath();
        ctx.fill();
      }
      break;
    }
    case 'heart': {
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.78);
      ctx.bezierCurveTo(cx - r * 1.12, cy + r * 0.12, cx - r * 1.0, cy - r * 0.85, cx, cy - r * 0.3);
      ctx.bezierCurveTo(cx + r * 1.0, cy - r * 0.85, cx + r * 1.12, cy + r * 0.12, cx, cy + r * 0.78);
      ctx.fill();
      break;
    }
    case 'clover': {
      const d = r * 0.38;
      const lr = r * 0.4;
      for (const [dx, dy] of [
        [0, -d],
        [d, 0],
        [0, d],
        [-d, 0],
      ]) {
        ctx.beginPath();
        ctx.arc(cx + dx, cy + dy, lr, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.lineWidth = size * 0.055;
      ctx.beginPath();
      ctx.moveTo(cx, cy + r * 0.35);
      ctx.quadraticCurveTo(cx + r * 0.15, cy + r * 0.78, cx + r * 0.42, cy + r * 0.98);
      ctx.stroke();
      break;
    }
    case 'crown':
    case 'sparkCrown': {
      ctx.beginPath();
      ctx.moveTo(cx - r * 0.78, cy + r * 0.38);
      ctx.lineTo(cx - r * 0.88, cy - r * 0.32);
      ctx.lineTo(cx - r * 0.36, cy + r * 0.04);
      ctx.lineTo(cx, cy - r * 0.56);
      ctx.lineTo(cx + r * 0.36, cy + r * 0.04);
      ctx.lineTo(cx + r * 0.88, cy - r * 0.32);
      ctx.lineTo(cx + r * 0.78, cy + r * 0.38);
      ctx.closePath();
      ctx.fill();
      ctx.beginPath();
      ctx.roundRect(cx - r * 0.76, cy + r * 0.46, r * 1.52, r * 0.24, r * 0.1);
      ctx.fill();
      if (icon === 'sparkCrown') {
        for (const [sx, sy, sr] of [
          [cx - r * 0.42, cy - r * 0.72, r * 0.18],
          [cx + r * 0.46, cy - r * 0.68, r * 0.15],
        ]) {
          ctx.beginPath();
          ctx.moveTo(sx, sy - sr);
          ctx.lineTo(sx + sr * 0.3, sy - sr * 0.3);
          ctx.lineTo(sx + sr, sy);
          ctx.lineTo(sx + sr * 0.3, sy + sr * 0.3);
          ctx.lineTo(sx, sy + sr);
          ctx.lineTo(sx - sr * 0.3, sy + sr * 0.3);
          ctx.lineTo(sx - sr, sy);
          ctx.lineTo(sx - sr * 0.3, sy - sr * 0.3);
          ctx.closePath();
          ctx.fill();
        }
      }
      break;
    }
    case 'diamond': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.92);
      ctx.lineTo(cx + r * 0.72, cy);
      ctx.lineTo(cx, cy + r * 0.92);
      ctx.lineTo(cx - r * 0.72, cy);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'bolt': {
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.18, cy - r * 0.94);
      ctx.lineTo(cx - r * 0.56, cy + r * 0.06);
      ctx.lineTo(cx - r * 0.04, cy + r * 0.06);
      ctx.lineTo(cx - r * 0.24, cy + r * 0.94);
      ctx.lineTo(cx + r * 0.56, cy - r * 0.08);
      ctx.lineTo(cx + r * 0.04, cy - r * 0.08);
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'drop': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.92);
      ctx.bezierCurveTo(cx + r * 0.82, cy + r * 0.05, cx + r * 0.76, cy + r * 0.92, cx, cy + r * 0.92);
      ctx.bezierCurveTo(cx - r * 0.76, cy + r * 0.92, cx - r * 0.82, cy + r * 0.05, cx, cy - r * 0.92);
      ctx.fill();
      break;
    }
    case 'moon': {
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.82, 0.35 * Math.PI, 1.65 * Math.PI, false);
      ctx.bezierCurveTo(cx + r * 0.1, cy - r * 0.55, cx + r * 0.1, cy + r * 0.55, cx + Math.cos(0.35 * Math.PI) * r * 0.82, cy + Math.sin(0.35 * Math.PI) * r * 0.82);
      ctx.fill();
      break;
    }
    case 'star': {
      ctx.beginPath();
      for (let i = 0; i < 10; i++) {
        const a = (i * Math.PI) / 5 - Math.PI / 2;
        const rad = i % 2 === 0 ? r * 0.92 : r * 0.4;
        const x = cx + Math.cos(a) * rad;
        const y = cy + Math.sin(a) * rad;
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.closePath();
      ctx.fill();
      break;
    }
    case 'spade': {
      ctx.beginPath();
      ctx.moveTo(cx, cy - r * 0.9);
      ctx.bezierCurveTo(cx + r * 1.05, cy - r * 0.05, cx + r * 0.9, cy + r * 0.68, cx + r * 0.12, cy + r * 0.42);
      ctx.lineTo(cx + r * 0.34, cy + r * 0.86);
      ctx.lineTo(cx - r * 0.34, cy + r * 0.86);
      ctx.lineTo(cx - r * 0.12, cy + r * 0.42);
      ctx.bezierCurveTo(cx - r * 0.9, cy + r * 0.68, cx - r * 1.05, cy - r * 0.05, cx, cy - r * 0.9);
      ctx.fill();
      break;
    }
    case 'snowflake': {
      ctx.lineWidth = size * 0.048;
      for (let i = 0; i < 3; i++) {
        const a = (i * Math.PI) / 3;
        ctx.beginPath();
        ctx.moveTo(cx - Math.cos(a) * r * 0.86, cy - Math.sin(a) * r * 0.86);
        ctx.lineTo(cx + Math.cos(a) * r * 0.86, cy + Math.sin(a) * r * 0.86);
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.arc(cx, cy, r * 0.24, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'question': {
      ctx.font = `900 ${Math.round(size * 0.56)}px 'Fredoka', 'Nunito', sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', cx, cy + size * 0.02);
      break;
    }
    default:
      break;
  }
}

/**
 * Generates Sobel normal-map + recessed cavity map + tight alpha mask for a debossed
 * CNC-stamped icon on the front hex facet.
 */
function getIconTextures(icon: NutIconId): IconTextureBundle {
  const cached = iconTextureCache.get(icon);
  if (cached) return cached;

  const S = 256;
  // 1. Crisp binary icon mask
  const maskCanvas = document.createElement('canvas');
  maskCanvas.width = S;
  maskCanvas.height = S;
  const mctx = maskCanvas.getContext('2d')!;
  mctx.clearRect(0, 0, S, S);
  drawVectorIconShape(mctx, icon, S);

  // 2. Softly blurred heightfield (1.0 = flat face, 0.0 = engraved bottom)
  const hCanvas = document.createElement('canvas');
  hCanvas.width = S;
  hCanvas.height = S;
  const hctx = hCanvas.getContext('2d')!;
  hctx.fillStyle = '#ffffff';
  hctx.fillRect(0, 0, S, S);
  hctx.filter = 'blur(2.4px)';
  hctx.globalCompositeOperation = 'source-over';
  // Stamp dark engraved cavity onto white heightfield
  const invCanvas = document.createElement('canvas');
  invCanvas.width = S;
  invCanvas.height = S;
  const ictx = invCanvas.getContext('2d')!;
  ictx.drawImage(maskCanvas, 0, 0);
  ictx.globalCompositeOperation = 'source-in';
  ictx.fillStyle = '#000000';
  ictx.fillRect(0, 0, S, S);
  hctx.drawImage(invCanvas, 0, 0);
  hctx.filter = 'none';

  const hData = hctx.getImageData(0, 0, S, S).data;

  // 3. Sobel normal map + tight alpha mask + cavity darkening map
  const nCanvas = document.createElement('canvas');
  nCanvas.width = S;
  nCanvas.height = S;
  const nctx = nCanvas.getContext('2d')!;
  const nImg = nctx.createImageData(S, S);

  const cCanvas = document.createElement('canvas');
  cCanvas.width = S;
  cCanvas.height = S;
  const cctx = cCanvas.getContext('2d')!;
  const cImg = cctx.createImageData(S, S);

  const aCanvas = document.createElement('canvas');
  aCanvas.width = S;
  aCanvas.height = S;
  const actx = aCanvas.getContext('2d')!;
  const aImg = actx.createImageData(S, S);

  const sampleH = (x: number, y: number): number => {
    const cx = Math.max(0, Math.min(S - 1, x));
    const cy = Math.max(0, Math.min(S - 1, y));
    return hData[(cy * S + cx) * 4] / 255;
  };

  const strength = 7.2;
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const tl = sampleH(x - 1, y - 1);
      const t = sampleH(x, y - 1);
      const tr = sampleH(x + 1, y - 1);
      const l = sampleH(x - 1, y);
      const c = sampleH(x, y);
      const r = sampleH(x + 1, y);
      const bl = sampleH(x - 1, y + 1);
      const b = sampleH(x, y + 1);
      const br = sampleH(x + 1, y + 1);

      const dx = tr + 2 * r + br - (tl + 2 * l + bl);
      const dy = bl + 2 * b + br - (tl + 2 * t + tr);
      let nx = -dx * strength;
      let ny = dy * strength;
      let nz = 1.0;
      const len = Math.hypot(nx, ny, nz);
      nx /= len;
      ny /= len;
      nz /= len;

      const idx = (y * S + x) * 4;
      nImg.data[idx] = Math.round((nx * 0.5 + 0.5) * 255);
      nImg.data[idx + 1] = Math.round((ny * 0.5 + 0.5) * 255);
      nImg.data[idx + 2] = Math.round((nz * 0.5 + 0.5) * 255);
      nImg.data[idx + 3] = 255;

      const depth = 1 - c;
      const cavity = Math.round(255 - depth * 64);
      cImg.data[idx] = cavity;
      cImg.data[idx + 1] = cavity;
      cImg.data[idx + 2] = cavity;
      cImg.data[idx + 3] = 255;

      // Keep outer region transparent so no quad seam ever appears on the hex facet
      const edgeGrad = Math.min(1, (Math.abs(dx) + Math.abs(dy)) * 1.45 + depth * 1.75);
      const alpha = edgeGrad > 0.02 ? Math.round(Math.min(1, edgeGrad * 1.25) * 255) : 0;
      aImg.data[idx] = alpha;
      aImg.data[idx + 1] = alpha;
      aImg.data[idx + 2] = alpha;
      aImg.data[idx + 3] = 255;
    }
  }

  nctx.putImageData(nImg, 0, 0);
  cctx.putImageData(cImg, 0, 0);
  actx.putImageData(aImg, 0, 0);

  const normalMap = new THREE.CanvasTexture(nCanvas);
  normalMap.minFilter = THREE.LinearFilter;
  normalMap.magFilter = THREE.LinearFilter;
  const cavityMap = new THREE.CanvasTexture(cCanvas);
  cavityMap.colorSpace = THREE.SRGBColorSpace;
  cavityMap.minFilter = THREE.LinearFilter;
  cavityMap.magFilter = THREE.LinearFilter;
  const alphaMap = new THREE.CanvasTexture(aCanvas);
  alphaMap.minFilter = THREE.LinearFilter;
  alphaMap.magFilter = THREE.LinearFilter;

  const bundle = { normalMap, cavityMap, alphaMap };
  iconTextureCache.set(icon, bundle);
  return bundle;
}

function getNutBodyMaterial(color: string, mystery: boolean): THREE.MeshPhysicalMaterial {
  const key = `${color}_${mystery ? 'm' : 's'}`;
  const cached = materialCache.get(key);
  if (cached) return cached;

  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: mystery ? 0.45 : 0.22,
    roughness: mystery ? 0.28 : 0.22,
    clearcoat: mystery ? 0.28 : 0.72,
    clearcoatRoughness: mystery ? 0.20 : 0.11,
    envMapIntensity: mystery ? 0.18 : 0.08,
    vertexColors: true,
  });
  materialCache.set(key, mat);
  return mat;
}

function getIconStampMaterial(
  color: string,
  icon: NutIconId,
  mystery: boolean,
): THREE.MeshPhysicalMaterial {
  const key = `${color}_${icon}_${mystery ? 'm' : 's'}`;
  const cached = stampMaterialCache.get(key);
  if (cached) return cached;

  const tex = getIconTextures(icon);
  const mat = new THREE.MeshPhysicalMaterial({
    color: new THREE.Color(color),
    metalness: mystery ? 0.36 : 0.16,
    roughness: mystery ? 0.42 : 0.46,
    clearcoat: 0.0,
    clearcoatRoughness: 0.5,
    envMapIntensity: mystery ? 0.16 : 0.08,
    map: tex.cavityMap,
    normalMap: tex.normalMap,
    normalScale: new THREE.Vector2(1.35, 1.35),
    alphaMap: tex.alphaMap,
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  stampMaterialCache.set(key, mat);
  return mat;
}

/**
 * Reusable Three.js Hex Nut component parameterized by `{ color, icon, mystery, closedCap }`.
 * Produces a CNC-chamfered 3D hex nut with curved facet arches, metallic internal bore threads,
 * and a debossed vector icon on the front center facet.
 */
export function createHexNutMesh(params: HexNutParams): THREE.Group {
  const { color, icon = 'none', mystery = false, closedCap = false } = params;
  const group = new THREE.Group();

  const bodyGeo = getHexNutGeometry(closedCap);
  const bodyMat = getNutBodyMaterial(color, mystery);
  const bodyMesh = new THREE.Mesh(bodyGeo, bodyMat);
  group.add(bodyMesh);

  if (!closedCap) {
    const boreMesh = new THREE.Mesh(getInnerThreadedBoreGeometry(), getInnerBoreMaterial());
    group.add(boreMesh);
  }

  if (icon && icon !== 'none') {
    if (!cachedPlaneGeo) {
      cachedPlaneGeo = new THREE.PlaneGeometry(0.8, 0.8);
    }
    const stampMat = getIconStampMaterial(color, icon, mystery);
    const stampMesh = new THREE.Mesh(cachedPlaneGeo, stampMat);
    stampMesh.position.set(0, 0, NUT_APOTHEM + 0.003);
    group.add(stampMesh);
  }

  return group;
}
