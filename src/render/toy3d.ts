import type { ColorId, SkinId } from '../game/types';
import { DIORAMA_THEMES, TOY_PALETTE } from './palette';

export type VoxelVariant = 'cube' | 'nano' | 'flower';

const tileStampCache = new Map<string, HTMLCanvasElement>();
const crateStampCache = new Map<string, HTMLCanvasElement>();
const ropeStampCache = new Map<string, HTMLCanvasElement>();
const boardStampCache = new Map<string, HTMLCanvasElement>();

function makeOffscreen(cssW: number, cssH: number, dpr: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(cssW * dpr));
  c.height = Math.max(1, Math.ceil(cssH * dpr));
  return c;
}

/**
 * Offscreen cached 2.5D extruded voxel tile (top glossy face + darker extruded front wall + optional frost shell).
 * Returning stamp has width = cellSize, height = cellSize + extrudeDepth + 2 so painter's order renders clean 3D stacks.
 */
export function getVoxelTileStamp(
  color: ColorId,
  cellSize: number,
  dpr: number,
  variant: VoxelVariant,
  frozen: boolean,
): { canvas: HTMLCanvasElement; extrudeDepth: number } {
  const extrudeDepth = Math.max(3, Math.round(cellSize * 0.4));
  const key = `${color}_${cellSize}_${dpr}_${variant}_${frozen ? 1 : 0}`;
  const cached = tileStampCache.get(key);
  if (cached) return { canvas: cached, extrudeDepth };

  const padBottom = 2;
  const stampW = cellSize;
  const stampH = cellSize + extrudeDepth + padBottom;
  const canvas = makeOffscreen(stampW, stampH, dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const pal = TOY_PALETTE[color];
  const gap = 0.7;
  const bx = gap;
  const by = gap;
  const bs = cellSize - gap * 2;
  const radius = Math.max(2, bs * 0.22);

  if (variant === 'flower') {
    // Plump 2.5D extruded blossom pedestal
    const cx = cellSize / 2;
    const cy = cellSize / 2;
    const r = cellSize * 0.44;

    // 2.5D drop shadow + stem base
    ctx.fillStyle = 'rgba(0, 0, 0, 0.32)';
    ctx.beginPath();
    ctx.ellipse(cx, cy + extrudeDepth * 0.65 + 2, r * 0.85, r * 0.55, 0, 0, Math.PI * 2);
    ctx.fill();

    // Extruded dark petal thickness
    ctx.fillStyle = pal.extrudeWall;
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * (r * 0.48);
      const py = cy + Math.sin(a) * (r * 0.48) + extrudeDepth * 0.45;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
    }

    // Glossy top petals
    for (let i = 0; i < 5; i++) {
      const a = (Math.PI * 2 * i) / 5 - Math.PI / 2;
      const px = cx + Math.cos(a) * (r * 0.48);
      const py = cy + Math.sin(a) * (r * 0.48);
      ctx.fillStyle = pal.fill;
      ctx.beginPath();
      ctx.arc(px, py, r * 0.42, 0, Math.PI * 2);
      ctx.fill();
      if (color === 'dark') {
        ctx.strokeStyle = '#8b82bd';
        ctx.lineWidth = 1.05;
        ctx.stroke();
      }
    }

    // Warm 11 o'clock specular on top petal
    ctx.fillStyle = pal.specular;
    ctx.globalAlpha = 0.55;
    ctx.beginPath();
    ctx.arc(cx - r * 0.16, cy - r * 0.45, Math.max(1.2, r * 0.18), 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    // Golden 3D center dome
    ctx.fillStyle = '#ca8a04';
    ctx.beginPath();
    ctx.arc(cx, cy + 1.2, Math.max(2, r * 0.34), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffd426';
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(2, r * 0.34), 0, Math.PI * 2);
    ctx.fill();
  } else {
    // 2.5D Ambient Occlusion drop shadow below cushion cube
    ctx.fillStyle = 'rgba(8, 6, 24, 0.48)';
    ctx.beginPath();
    ctx.roundRect(bx + 0.6, by + 2.4, bs, bs + extrudeDepth, radius);
    ctx.fill();

    // Vertical front extrusion wall with warm-to-deep shadow bevel
    const wallVert = ctx.createLinearGradient(0, by + bs * 0.45, 0, by + bs + extrudeDepth);
    wallVert.addColorStop(0, pal.extrudeWall);
    wallVert.addColorStop(1, pal.shade);
    ctx.fillStyle = wallVert;
    ctx.beginPath();
    ctx.roundRect(bx, by + 1, bs, bs + extrudeDepth - 1, radius);
    ctx.fill();

    // Subtle left-to-right gradient shading across front wall
    const wallGrad = ctx.createLinearGradient(bx, 0, bx + bs, 0);
    wallGrad.addColorStop(0, 'rgba(255,255,255,0.12)');
    wallGrad.addColorStop(0.65, 'rgba(0,0,0,0)');
    wallGrad.addColorStop(1, 'rgba(0,0,0,0.24)');
    ctx.fillStyle = wallGrad;
    ctx.beginPath();
    ctx.roundRect(bx, by + bs * 0.5, bs, bs * 0.5 + extrudeDepth, radius);
    ctx.fill();

    // Plump glossy top cushion gradient (no harsh white rectangle stroke!)
    const topGrad = ctx.createLinearGradient(bx, by, bx + bs, by + bs);
    topGrad.addColorStop(0, color === 'white' ? '#ffffff' : pal.highlight);
    topGrad.addColorStop(0.45, pal.fill);
    topGrad.addColorStop(1, pal.extrudeWall);
    ctx.fillStyle = topGrad;
    ctx.beginPath();
    ctx.roundRect(bx, by, bs, bs, radius);
    ctx.fill();

    // Soft top-left catchlight edge only
    ctx.strokeStyle = pal.specular;
    ctx.globalAlpha = color === 'white' ? 0.72 : 0.42;
    ctx.lineWidth = 1.05;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(bx + radius * 0.65, by + bs * 0.62);
    ctx.lineTo(bx + radius * 0.65, by + radius);
    ctx.quadraticCurveTo(bx + radius * 0.65, by + 0.8, bx + radius, by + 0.8);
    ctx.lineTo(bx + bs * 0.78, by + 0.8);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // 11 o'clock specular shine pill
    ctx.fillStyle = pal.specular;
    ctx.globalAlpha = 0.5;
    ctx.beginPath();
    ctx.roundRect(bx + 1.8, by + 1.6, Math.max(2.5, bs * 0.44), Math.max(1.4, bs * 0.17), radius * 0.6);
    ctx.fill();
    ctx.globalAlpha = 1;

    if (variant === 'nano') {
      // Glowing cyber core diode in center
      ctx.fillStyle = pal.shade;
      ctx.beginPath();
      ctx.arc(cellSize / 2, cellSize / 2, Math.max(2, bs * 0.24), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.specular;
      ctx.beginPath();
      ctx.arc(cellSize / 2, cellSize / 2, Math.max(1.2, bs * 0.14), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (frozen) {
    // Translucent cyan-white ice crystal shell
    ctx.fillStyle = 'rgba(186, 230, 253, 0.52)';
    ctx.strokeStyle = '#e0f2fe';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(bx, by, bs, bs + extrudeDepth * 0.6, radius);
    ctx.fill();
    ctx.stroke();

    // Diagonal frost glint
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(bx + bs * 0.22, by + bs * 0.22);
    ctx.lineTo(bx + bs * 0.55, by + bs * 0.55);
    ctx.moveTo(bx + bs * 0.48, by + bs * 0.18);
    ctx.lineTo(bx + bs * 0.72, by + bs * 0.42);
    ctx.stroke();
  }

  if (tileStampCache.size > 400) tileStampCache.clear();
  tileStampCache.set(key, canvas);
  return { canvas, extrudeDepth };
}

/** Pre-renders an embedded 2.5D wooden/stone crate blocker stamp */
export function getCrateStamp(cellSize: number, dpr: number): { canvas: HTMLCanvasElement; extrudeDepth: number } {
  const extrudeDepth = Math.max(3, Math.round(cellSize * 0.42));
  const key = `crate_${cellSize}_${dpr}`;
  const cached = crateStampCache.get(key);
  if (cached) return { canvas: cached, extrudeDepth };

  const stampW = cellSize;
  const stampH = cellSize + extrudeDepth + 2;
  const canvas = makeOffscreen(stampW, stampH, dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const bx = 0.7;
  const by = 0.7;
  const bs = cellSize - 1.4;
  const rad = Math.max(2, bs * 0.2);

  ctx.fillStyle = 'rgba(10, 8, 28, 0.45)';
  ctx.beginPath();
  ctx.roundRect(bx + 0.5, by + 2, bs, bs + extrudeDepth, rad);
  ctx.fill();

  // Extruded dark wood front wall
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(bx, by + 1, bs, bs + extrudeDepth - 1, rad);
  ctx.fill();

  // Crate top face
  ctx.fillStyle = '#d97706';
  ctx.strokeStyle = '#fef3c7';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(bx, by, bs, bs, rad);
  ctx.fill();
  ctx.stroke();

  // Cross planks
  ctx.strokeStyle = '#92400e';
  ctx.lineWidth = Math.max(1.4, bs * 0.12);
  ctx.beginPath();
  ctx.moveTo(bx + bs * 0.2, by + bs * 0.2);
  ctx.lineTo(bx + bs * 0.8, by + bs * 0.8);
  ctx.moveTo(bx + bs * 0.8, by + bs * 0.2);
  ctx.lineTo(bx + bs * 0.2, by + bs * 0.8);
  ctx.stroke();

  if (crateStampCache.size > 40) crateStampCache.clear();
  crateStampCache.set(key, canvas);
  return { canvas: cached ?? canvas, extrudeDepth };
}

/** Pre-renders the static molded diorama board frame + floor grid + collection hole */
export function getDioramaBoardStamp(
  cssW: number,
  cssH: number,
  boardX: number,
  boardY: number,
  gridW: number,
  gridH: number,
  rows: number,
  cols: number,
  cellSize: number,
  nestX: number,
  nestY: number,
  skin: SkinId,
  dpr: number,
): HTMLCanvasElement {
  const key = `${cssW}_${cssH}_${boardX}_${boardY}_${rows}_${cols}_${skin}_${dpr}`;
  const cached = boardStampCache.get(key);
  if (cached) return cached;

  const canvas = makeOffscreen(cssW, cssH, dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const theme = DIORAMA_THEMES[skin] ?? DIORAMA_THEMES.ants;

  // Soft diorama drop shadow + extruded 3D lower tray skirt
  ctx.save();
  ctx.shadowColor = 'rgba(6, 4, 20, 0.56)';
  ctx.shadowBlur = 18;
  ctx.shadowOffsetY = 8;
  ctx.beginPath();
  ctx.roundRect(boardX - 13, boardY - 8, gridW + 26, gridH + 30, 22);
  ctx.fillStyle = '#3f426e';
  ctx.fill();
  ctx.restore();

  // Top molded diorama bezel
  ctx.beginPath();
  ctx.roundRect(boardX - 13, boardY - 13, gridW + 26, gridH + 30, 22);
  ctx.fillStyle = theme.frameOuter;
  ctx.fill();

  // Rim highlight & stroke
  ctx.beginPath();
  ctx.roundRect(boardX - 13, boardY - 13, gridW + 26, gridH + 30, 22);
  ctx.strokeStyle = theme.frameStroke;
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Top-left frame specular arc
  ctx.beginPath();
  ctx.roundRect(boardX - 11, boardY - 11, gridW + 22, gridH + 26, 20);
  ctx.strokeStyle = theme.frameHighlight;
  ctx.globalAlpha = 0.55;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  ctx.globalAlpha = 1;

  // Inner inset bevel
  ctx.beginPath();
  ctx.roundRect(boardX - 5, boardY - 5, gridW + 10, gridH + 14, 13);
  ctx.fillStyle = theme.frameBevel;
  ctx.fill();

  // Recessed floor bed
  ctx.beginPath();
  ctx.roundRect(boardX - 1, boardY - 1, gridW + 2, gridH + 6, 9);
  ctx.fillStyle = theme.bedBg;
  ctx.fill();

  // Subtle floor grid tiles
  ctx.strokeStyle = theme.bedGridLine;
  ctx.lineWidth = 1;
  for (let r = 1; r < rows; r++) {
    const ly = boardY + r * cellSize;
    ctx.beginPath();
    ctx.moveTo(boardX, ly);
    ctx.lineTo(boardX + gridW, ly);
    ctx.stroke();
  }
  for (let c = 1; c < cols; c++) {
    const lx = boardX + c * cellSize;
    ctx.beginPath();
    ctx.moveTo(lx, boardY);
    ctx.lineTo(lx, boardY + gridH);
    ctx.stroke();
  }

  // Molded portal / hive below frame (skipped on Ants so ants march cleanly up from dock trails)
  if (skin !== 'ants') {
    const holeGrad = ctx.createRadialGradient(nestX, nestY + 1, 2, nestX, nestY, 26);
    holeGrad.addColorStop(0, theme.holeInner);
    holeGrad.addColorStop(0.76, theme.holeOuter);
    holeGrad.addColorStop(1, theme.frameOuter);

    ctx.fillStyle = holeGrad;
    ctx.beginPath();
    ctx.ellipse(nestX, nestY, 26, 10.5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = theme.holeRim;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  if (boardStampCache.size > 16) boardStampCache.clear();
  boardStampCache.set(key, canvas);
  return canvas;
}

function draw3DSphere(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
  lightColor: string,
  midColor: string,
  darkColor: string,
) {
  const grad = ctx.createRadialGradient(
    cx - rx * 0.35,
    cy - ry * 0.35,
    rx * 0.08,
    cx,
    cy,
    Math.max(rx, ry) * 1.15,
  );
  grad.addColorStop(0, lightColor);
  grad.addColorStop(0.55, midColor);
  grad.addColorStop(1, darkColor);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();
}

/** High-contrast 3D vinyl collector rendered onto Canvas (Ants, Nanobots, or classic yellow-black Bumblebees) */
export function drawVinylCollector(
  ctx: CanvasRenderingContext2D,
  skin: SkinId,
  x: number,
  y: number,
  angle: number,
  carryColor: ColorId,
  carrying: boolean,
  scale: number,
  walkCycle: number,
  now: number,
): void {
  const pal = TOY_PALETTE[carryColor];

  if (skin === 'bees') {
    // Classic yellow-and-black 3D bumblebee collecting matching flower blocks
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
    ctx.beginPath();
    ctx.ellipse(x + 2, y + 6, scale * 0.52, scale * 0.32, angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    const wingFlap = Math.sin(now * 0.055) * 0.24;
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.7)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(-scale * 0.05, -scale * (0.46 + wingFlap), scale * 0.3, scale * 0.44, -0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(-scale * 0.05, scale * (0.46 + wingFlap), scale * 0.3, scale * 0.44, 0.28, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Classic golden yellow + dark black stripes + matching flower pollen collar
    draw3DSphere(ctx, 0, 0, scale * 0.55, scale * 0.38, '#fff08a', '#ffd426', '#ca8a04');
    ctx.fillStyle = '#1e1b18';
    ctx.fillRect(-scale * 0.32, -scale * 0.28, scale * 0.16, scale * 0.56);
    ctx.fillRect(scale * 0.02, -scale * 0.31, scale * 0.16, scale * 0.62);
    draw3DSphere(ctx, scale * 0.24, 0, scale * 0.16, scale * 0.27, pal.highlight, pal.fill, pal.shade);

    // Cute head + eyes
    draw3DSphere(ctx, scale * 0.44, 0, scale * 0.22, scale * 0.22, '#57534e', '#292524', '#0c0a09');
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(scale * 0.52, -scale * 0.09, scale * 0.07, 0, Math.PI * 2);
    ctx.arc(scale * 0.52, scale * 0.09, scale * 0.07, 0, Math.PI * 2);
    ctx.fill();

    if (carrying) {
      draw3DSphere(ctx, -scale * 0.16, 0, scale * 0.27, scale * 0.27, pal.specular, pal.fill, pal.shade);
    }
    ctx.restore();
    return;
  }

  if (skin === 'nanobots') {
    ctx.save();
    ctx.fillStyle = 'rgba(0, 0, 0, 0.42)';
    ctx.beginPath();
    ctx.ellipse(x + 1.5, y + 3.5, scale * 0.68, scale * 0.46, angle, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angle);

    ctx.strokeStyle = carryColor === 'dark' ? pal.highlight : pal.fill;
    ctx.lineWidth = 2.1;
    ctx.lineCap = 'round';
    const legs = [
      { x: -scale * 0.22, side: -1, phase: 0 },
      { x: scale * 0.22, side: -1, phase: Math.PI },
      { x: -scale * 0.22, side: 1, phase: Math.PI },
      { x: scale * 0.22, side: 1, phase: 0 },
    ];
    for (const l of legs) {
      const step = Math.sin(walkCycle + l.phase) * scale * 0.22;
      ctx.beginPath();
      ctx.moveTo(l.x, l.side * scale * 0.24);
      ctx.lineTo(l.x + step * 0.6, l.side * scale * 0.56);
      ctx.lineTo(l.x + step, l.side * scale * 0.74);
      ctx.stroke();
    }

    draw3DSphere(ctx, 0, 0, scale * 0.48, scale * 0.38, pal.specular, pal.fill, pal.extrudeWall);
    ctx.strokeStyle = pal.highlight;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.roundRect(scale * 0.1, -scale * 0.22, scale * 0.28, scale * 0.44, 4);
    ctx.fill();

    ctx.fillStyle = pal.specular;
    ctx.beginPath();
    ctx.arc(scale * 0.24, 0, scale * 0.13, 0, Math.PI * 2);
    ctx.fill();

    if (carrying) {
      draw3DSphere(ctx, -scale * 0.16, 0, scale * 0.28, scale * 0.28, pal.specular, pal.fill, pal.shade);
    }
    ctx.restore();
    return;
  }

  // Colour-matched 3-segment plump glossy 3D vinyl Ant matching 01_ant_colony_target.jpg
  const antSpec =
    carryColor === 'dark' ? '#efeaff' : carryColor === 'white' ? '#ffffff' : pal.specular;
  const antHi =
    carryColor === 'dark' ? '#958ad4' : carryColor === 'white' ? '#f8fafc' : pal.highlight;
  const antFill =
    carryColor === 'dark' ? '#4b4570' : carryColor === 'white' ? '#e2e8f0' : pal.fill;
  const antShade =
    carryColor === 'dark' ? '#231e3d' : carryColor === 'white' ? '#64748b' : pal.shade;
  const antLegFill =
    carryColor === 'dark' ? '#8b82c4' : carryColor === 'white' ? '#cbd5e1' : pal.fill;

  ctx.save();
  ctx.fillStyle = 'rgba(6, 4, 18, 0.44)';
  ctx.beginPath();
  ctx.ellipse(x + 1.2, y + 3.5, scale * 0.8, scale * 0.48, angle, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  // 6 curved, jointed colour-matched vinyl legs (contour shadow + glossy fill)
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  const legPairs = [
    { x: -scale * 0.18, kneeX: -scale * 0.28, tipX: -scale * 0.46, reach: 0.72, phase: 0 },
    { x: -scale * 0.01, kneeX: -scale * 0.04, tipX: -scale * 0.08, reach: 0.76, phase: Math.PI },
    { x: scale * 0.2, kneeX: scale * 0.3, tipX: scale * 0.44, reach: 0.7, phase: 0 },
  ];
  for (const leg of legPairs) {
    const swingL = Math.sin(walkCycle + leg.phase) * scale * 0.18;
    const swingR = Math.sin(walkCycle + leg.phase + Math.PI) * scale * 0.18;

    for (const [passW, strokeCol] of [
      [Math.max(2.1, scale * 0.2), 'rgba(14, 10, 28, 0.8)'],
      [Math.max(1.25, scale * 0.125), antLegFill],
    ] as const) {
      ctx.strokeStyle = strokeCol;
      ctx.lineWidth = passW;

      ctx.beginPath();
      ctx.moveTo(leg.x, -scale * 0.14);
      ctx.quadraticCurveTo(
        leg.kneeX + swingL * 0.5,
        -scale * (leg.reach * 0.72),
        leg.tipX + swingL,
        -scale * leg.reach,
      );
      ctx.stroke();

      ctx.beginPath();
      ctx.moveTo(leg.x, scale * 0.14);
      ctx.quadraticCurveTo(
        leg.kneeX + swingR * 0.5,
        scale * (leg.reach * 0.72),
        leg.tipX + swingR,
        scale * leg.reach,
      );
      ctx.stroke();
    }
  }

  // Curved colour-matched clubbed antennae
  const antWiggle = Math.sin(walkCycle * 0.7) * scale * 0.06;
  const antPts: [number, number][] = [
    [-1, -scale * 0.34 + antWiggle],
    [1, scale * 0.34 - antWiggle],
  ];
  for (const [side, tipY] of antPts) {
    const sy = side * scale * 0.14;
    const cy = side * scale * 0.28 + antWiggle * side * 0.4;
    ctx.strokeStyle = 'rgba(14, 10, 28, 0.8)';
    ctx.lineWidth = Math.max(1.9, scale * 0.17);
    ctx.beginPath();
    ctx.moveTo(scale * 0.5, sy);
    ctx.quadraticCurveTo(scale * 0.72, cy, scale * 0.86, tipY);
    ctx.stroke();

    ctx.strokeStyle = antLegFill;
    ctx.lineWidth = Math.max(1.1, scale * 0.1);
    ctx.stroke();

    ctx.fillStyle = antHi;
    ctx.strokeStyle = '#151029';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.arc(scale * 0.86, tipY, scale * 0.085, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 1. Plump 3D glossy Abdomen / Gaster
  draw3DSphere(ctx, -scale * 0.5, 0, scale * 0.4, scale * 0.35, antSpec, antFill, antShade);
  ctx.strokeStyle = '#151029';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.58)';
  ctx.beginPath();
  ctx.ellipse(-scale * 0.6, -scale * 0.14, scale * 0.12, scale * 0.065, -0.35, 0, Math.PI * 2);
  ctx.fill();

  // 2. Distinct glossy Thorax bead
  draw3DSphere(ctx, -scale * 0.02, 0, scale * 0.24, scale * 0.22, antSpec, antFill, antShade);
  ctx.strokeStyle = '#151029';
  ctx.lineWidth = 1.05;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.54)';
  ctx.beginPath();
  ctx.ellipse(-scale * 0.08, -scale * 0.09, scale * 0.075, scale * 0.04, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // 3. Sculpted glossy Head sphere
  draw3DSphere(ctx, scale * 0.39, 0, scale * 0.3, scale * 0.29, antSpec, antFill, antShade);
  ctx.strokeStyle = '#151029';
  ctx.lineWidth = 1.1;
  ctx.stroke();
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)';
  ctx.beginPath();
  ctx.ellipse(scale * 0.33, -scale * 0.12, scale * 0.09, scale * 0.05, -0.3, 0, Math.PI * 2);
  ctx.fill();

  // Big side-mounted expressive 3D eyes
  for (const ey of [-scale * 0.19, scale * 0.19]) {
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#151029';
    ctx.lineWidth = 0.95;
    ctx.beginPath();
    ctx.ellipse(scale * 0.45, ey, scale * 0.115, scale * 0.095, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#111827';
    ctx.beginPath();
    ctx.arc(scale * 0.49, ey, scale * 0.052, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(scale * 0.51, ey - scale * 0.02, scale * 0.02, 0, Math.PI * 2);
    ctx.fill();
  }

  // Carried 2.5D coloured block balanced neatly on middle bead
  if (carrying) {
    const cs = scale * 0.44;
    const cx0 = -scale * 0.12 - cs * 0.5;
    const cy0 = -cs * 0.5;
    ctx.fillStyle = pal.extrudeWall;
    ctx.beginPath();
    ctx.roundRect(cx0, cy0 + 1.8, cs, cs, 2.5);
    ctx.fill();

    ctx.fillStyle = antFill;
    ctx.strokeStyle = '#151029';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.roundRect(cx0, cy0, cs, cs, 2.5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = antSpec;
    ctx.globalAlpha = 0.65;
    ctx.beginPath();
    ctx.roundRect(cx0 + 1.5, cy0 + 1.2, cs * 0.46, cs * 0.22, 1.5);
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

/** Pre-renders a 3D carnival rope-cloud knot blocker stamp for Balloon Pop crates */
export function getRopeAnchorStamp(
  cellSize: number,
  dpr: number,
): { canvas: HTMLCanvasElement; extrudeDepth: number } {
  const extrudeDepth = Math.max(3, Math.round(cellSize * 0.38));
  const key = `rope_${cellSize}_${dpr}`;
  const cached = ropeStampCache.get(key);
  if (cached) return { canvas: cached, extrudeDepth };

  const stampW = cellSize;
  const stampH = cellSize + extrudeDepth + 2;
  const canvas = makeOffscreen(stampW, stampH, dpr);
  const ctx = canvas.getContext('2d')!;
  ctx.scale(dpr, dpr);

  const bx = 0.7;
  const by = 0.7;
  const bs = cellSize - 1.4;
  const rad = Math.max(2, bs * 0.28);

  ctx.fillStyle = 'rgba(10, 8, 28, 0.42)';
  ctx.beginPath();
  ctx.roundRect(bx + 0.5, by + 2, bs, bs + extrudeDepth, rad);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.beginPath();
  ctx.roundRect(bx, by + 1, bs, bs + extrudeDepth - 1, rad);
  ctx.fill();

  ctx.fillStyle = '#cbd5e1';
  ctx.strokeStyle = '#f8fafc';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.roundRect(bx, by, bs, bs, rad);
  ctx.fill();
  ctx.stroke();

  // Crossed golden rope straps
  ctx.strokeStyle = '#b45309';
  ctx.lineWidth = Math.max(1.6, bs * 0.16);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(bx + bs * 0.2, by + bs * 0.2);
  ctx.lineTo(bx + bs * 0.8, by + bs * 0.8);
  ctx.moveTo(bx + bs * 0.8, by + bs * 0.2);
  ctx.lineTo(bx + bs * 0.2, by + bs * 0.8);
  ctx.stroke();

  if (ropeStampCache.size > 40) ropeStampCache.clear();
  ropeStampCache.set(key, canvas);
  return { canvas, extrudeDepth };
}

/** Plump 3D vinyl piggy/cannon blaster riding the orbital conveyor track */
export function draw3DLoopShooter(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: ColorId,
  ammo: number,
  recoil: number,
  scale = 14,
): void {
  const pal = TOY_PALETTE[color];
  const kickBack = recoil * 4.5;
  const sx = x - Math.cos(angle) * kickBack;
  const sy = y - Math.sin(angle) * kickBack;

  ctx.save();
  ctx.translate(sx, sy);

  // Drop shadow
  ctx.fillStyle = 'rgba(10, 8, 28, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, scale * 0.58, scale * 0.96, scale * 0.48, 0, 0, Math.PI * 2);
  ctx.fill();

  // Rotated piggy ears + recoiling snout nozzle
  ctx.save();
  ctx.rotate(angle);

  // Ears on back sides
  ctx.fillStyle = pal.shade;
  ctx.strokeStyle = '#191630';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-scale * 0.2, -scale * 0.72);
  ctx.lineTo(-scale * 0.55, -scale * 1.12);
  ctx.lineTo(scale * 0.16, -scale * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(-scale * 0.2, scale * 0.72);
  ctx.lineTo(-scale * 0.55, scale * 1.12);
  ctx.lineTo(scale * 0.16, scale * 0.82);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Snout nozzle extending forward toward board edge
  const barrelLen = scale * (0.88 - recoil * 0.22);
  ctx.fillStyle = pal.extrudeWall;
  ctx.beginPath();
  ctx.roundRect(scale * 0.2, -scale * 0.38, barrelLen, scale * 0.76, 4);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(scale * 0.2 + barrelLen - 1.5, 0, scale * 0.22, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();

  // Plump 3D rounded vinyl body with warm key-light highlight
  const squashX = scale * (1 + recoil * 0.14);
  const squashY = scale * (1 - recoil * 0.1);
  const grad = ctx.createRadialGradient(-scale * 0.3, -scale * 0.35, 1.5, 0, 0, scale * 1.15);
  grad.addColorStop(0, pal.specular);
  grad.addColorStop(0.45, pal.fill);
  grad.addColorStop(1, pal.extrudeWall);

  ctx.fillStyle = grad;
  ctx.strokeStyle = '#fff6e5';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.ellipse(0, 0, squashX, squashY, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Outlined Fredoka ammo badge
  ctx.font = `700 ${Math.round(scale * 0.86)}px 'Fredoka', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.lineJoin = 'round';
  ctx.lineWidth = 3.2;
  ctx.strokeStyle = '#191630';
  ctx.strokeText(String(ammo), 0, 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillText(String(ammo), 0, 1);

  ctx.restore();
}

/** 3D glossy teardrop latex balloon with 2-hit metallic armor overlay and neighbor jostle */
export function draw3DBalloon(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  cellSize: number,
  color: ColorId,
  armored: boolean,
  isTarget: boolean,
  now: number,
  phaseOffset: number,
  jostleX = 0,
  jostleY = 0,
): void {
  const pal = TOY_PALETTE[color];
  const bob = Math.sin(now * 0.0042 + phaseOffset) * (cellSize * 0.045);
  const cx = x + cellSize / 2 + jostleX;
  const cy = y + cellSize * 0.44 + bob + jostleY;
  const rx = cellSize * 0.41;
  const ry = cellSize * 0.46;

  // String
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.52)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy + ry);
  ctx.quadraticCurveTo(cx + 2, cy + ry + cellSize * 0.1, cx - 1, cy + ry + cellSize * 0.22);
  ctx.stroke();

  // Soft cast shadow behind inflated latex
  ctx.fillStyle = 'rgba(10, 8, 28, 0.3)';
  ctx.beginPath();
  ctx.ellipse(cx + 1.2, cy + 2.2, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // Knot at base
  ctx.fillStyle = pal.extrudeWall;
  ctx.beginPath();
  ctx.moveTo(cx - rx * 0.18, cy + ry + 1.5);
  ctx.lineTo(cx + rx * 0.18, cy + ry + 1.5);
  ctx.lineTo(cx, cy + ry - 1.5);
  ctx.closePath();
  ctx.fill();

  const grad = ctx.createRadialGradient(
    cx - rx * 0.32,
    cy - ry * 0.34,
    0.8,
    cx,
    cy,
    ry * 1.18,
  );
  grad.addColorStop(0, armored ? '#f8fafc' : pal.specular);
  grad.addColorStop(0.45, pal.fill);
  grad.addColorStop(1, pal.extrudeWall);

  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
  ctx.fill();

  // 11 o'clock specular latex glint crescent
  ctx.fillStyle = 'rgba(255, 255, 255, 0.62)';
  ctx.beginPath();
  ctx.ellipse(cx - rx * 0.34, cy - ry * 0.32, rx * 0.16, ry * 0.28, -0.35, 0, Math.PI * 2);
  ctx.fill();

  if (armored) {
    // 2-hit metallic steel band across balloon belly
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = Math.max(1.4, cellSize * 0.12);
    ctx.beginPath();
    ctx.ellipse(cx, cy + ry * 0.08, rx * 0.88, ry * 0.26, 0, 0, Math.PI);
    ctx.stroke();
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 0.8;
    ctx.stroke();
  }

  if (isTarget) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx + 0.6, ry + 0.6, 0, 0, Math.PI * 2);
    ctx.stroke();
  }
}

/** 3D swiveling mini-ballista turret rendered on the bottom gallery rail for Balloon Pop */
export function draw3DTurretOnRail(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  color: ColorId,
  recoil: number,
  scale = 12,
): void {
  const pal = TOY_PALETTE[color];
  ctx.save();
  ctx.translate(x, y);

  // Rail pedestal shadow + base
  ctx.fillStyle = 'rgba(10, 8, 28, 0.45)';
  ctx.beginPath();
  ctx.ellipse(0, 5, scale * 0.9, scale * 0.45, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1e293b';
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.arc(0, 1, scale * 0.72, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Swiveling barrel pointing at active dart angle
  ctx.save();
  ctx.rotate(angle);
  const back = recoil * 3.5;
  ctx.fillStyle = pal.extrudeWall;
  ctx.strokeStyle = '#191630';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(scale * 0.1 - back, -scale * 0.26, scale * 0.92, scale * 0.52, 3);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Domed colored turret cap
  const grad = ctx.createRadialGradient(-scale * 0.25, -scale * 0.3, 1, 0, 0, scale * 0.8);
  grad.addColorStop(0, pal.specular);
  grad.addColorStop(0.5, pal.fill);
  grad.addColorStop(1, pal.shade);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, scale * 0.56, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
