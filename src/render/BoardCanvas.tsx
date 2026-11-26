import React, { useEffect, useRef } from 'react';
import { getExposedSet } from '../game/exposure';
import { samplePath } from '../game/pathfinding';
import type { ColorId, CrateBlocker, GameState } from '../game/types';
import { JuiceController } from './juice';
import { TOY_PALETTE } from './palette';
import {
  draw3DBalloon,
  draw3DTurretOnRail,
  drawVinylCollector,
  getCrateStamp,
  getDioramaBoardStamp,
  getRopeAnchorStamp,
  getVoxelTileStamp,
  type VoxelVariant,
} from './toy3d';

interface BoardCanvasProps {
  gameState: GameState;
  juice: JuiceController;
  onSelectColorFromBoard?: (color: ColorId) => void;
}

export const BoardCanvas: React.FC<BoardCanvasProps> = ({
  gameState,
  juice,
  onSelectColorFromBoard,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const layoutRef = useRef<{
    boardX: number;
    boardY: number;
    cellSize: number;
    width: number;
    height: number;
  }>({ boardX: 0, boardY: 0, cellSize: 20, width: 320, height: 320 });

  useEffect(() => {
    let rafId = 0;

    const render = (now: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(200, Math.floor(rect.width));
      const cssH = Math.max(200, Math.floor(rect.height));

      if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
        canvas.width = Math.floor(cssW * dpr);
        canvas.height = Math.floor(cssH * dpr);
      }

      ctx.save();
      ctx.scale(dpr, dpr);
      ctx.clearRect(0, 0, cssW, cssH);

      // Apply damped impact shake from JuiceController
      ctx.translate(juice.shakeOffsetX, juice.shakeOffsetY);

      const skin = gameState.skin;
      const nestAreaH = 34;
      const pad = 8;
      const availW = cssW - pad * 2 - 18;
      const availH = cssH - pad * 2 - nestAreaH - 12;
      const cellSize = Math.max(
        6,
        Math.floor(
          Math.min(
            availW / Math.max(1, gameState.cols),
            availH / Math.max(1, gameState.rows),
          ),
        ),
      );
      const gridW = cellSize * gameState.cols;
      const gridH = cellSize * gameState.rows;
      const boardX = Math.floor((cssW - gridW) / 2);
      const boardY = Math.floor((cssH - nestAreaH - gridH) / 2);

      layoutRef.current = { boardX, boardY, cellSize, width: cssW, height: cssH };

      const nestX = boardX + gridW / 2;
      const nestY = boardY + gridH + 22;

      // Blit cached molded diorama bezel + grid bed + hole stamp (60fps static cache)
      const boardStamp = getDioramaBoardStamp(
        cssW,
        cssH,
        boardX,
        boardY,
        gridW,
        gridH,
        gameState.rows,
        gameState.cols,
        cellSize,
        nestX,
        nestY,
        skin,
        dpr,
      );
      ctx.drawImage(boardStamp, 0, 0, cssW, cssH);

      const exposedSet = getExposedSet(
        gameState.grid,
        gameState.exposureMode,
        gameState.crates,
      );
      const activeSlotColors = new Set(
        gameState.slots.filter((s) => s !== null && s.remaining > 0).map((s) => s!.color),
      );

      const activeCrates = new Map<string, CrateBlocker>();
      for (const crate of gameState.crates) {
        if (crate.hp > 0) {
          activeCrates.set(`${crate.row},${crate.col}`, crate);
        }
      }

      const variant: VoxelVariant =
        skin === 'bees' ? 'flower' : skin === 'nanobots' ? 'nano' : 'cube';

      // Draw 2.5D extruded voxels and interior crates in top-to-bottom painter's order
      for (let r = 0; r < gameState.rows; r++) {
        for (let c = 0; c < gameState.cols; c++) {
          const x = boardX + c * cellSize;
          const y = boardY + r * cellSize;

          const crate = activeCrates.get(`${r},${c}`);
          if (crate) {
            const { canvas: cStamp, extrudeDepth } =
              skin === 'balloons'
                ? getRopeAnchorStamp(cellSize, dpr)
                : getCrateStamp(cellSize, dpr);
            ctx.drawImage(cStamp, x, y, cellSize, cellSize + extrudeDepth + 2);

            // Outlined HP count badge on crate / rope-anchor
            const fontSize = Math.max(9, Math.round(cellSize * 0.56));
            ctx.font = `700 ${fontSize}px 'Fredoka', sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.lineJoin = 'round';
            ctx.strokeStyle = '#1c102b';
            ctx.lineWidth = 3;
            const cx = x + cellSize / 2;
            const cy = y + cellSize * 0.48;
            ctx.strokeText(String(crate.hp), cx, cy);
            ctx.fillStyle = skin === 'balloons' ? '#ffffff' : '#fef3c7';
            ctx.fillText(String(crate.hp), cx, cy);
            continue;
          }

          const color = gameState.grid[r][c];
          if (!color) continue;

          const isExposed = exposedSet.has(`${r},${c}`);
          const highlight =
            gameState.activeMode === 'clearColor' ||
            (isExposed && activeSlotColors.has(color));

          if (skin === 'balloons') {
            const armored = Boolean(gameState.iceGrid[r]?.[c]);
            let jx = 0;
            let jy = 0;
            for (const pc of gameState.poppingCells) {
              const dr = r - pc.row;
              const dc = c - pc.col;
              const d = Math.hypot(dr, dc);
              if (d > 0.1 && d <= 2.2) {
                const kick = Math.sin((pc.life / pc.maxLife) * Math.PI) * (cellSize * 0.14);
                jx += (dc / d) * kick;
                jy += (dr / d) * kick;
              }
            }
            draw3DBalloon(
              ctx,
              x,
              y,
              cellSize,
              color,
              armored,
              highlight,
              now,
              r + c,
              jx,
              jy,
            );
          } else {
            const frozen = Boolean(gameState.iceGrid[r]?.[c]);
            const { canvas: stamp, extrudeDepth } = getVoxelTileStamp(
              color,
              cellSize,
              dpr,
              variant,
              frozen,
            );
            ctx.drawImage(stamp, x, y, cellSize, cellSize + extrudeDepth + 2);

            if (highlight && skin !== 'bees') {
              ctx.strokeStyle =
                skin === 'nanobots' ? 'rgba(125, 211, 252, 0.92)' : 'rgba(255, 248, 225, 0.88)';
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.roundRect(
                x + 1.1,
                y + 1.1,
                cellSize - 2.2,
                cellSize - 2.2,
                Math.max(2, (cellSize - 2.2) * 0.2),
              );
              ctx.stroke();
            } else if (highlight && skin === 'bees') {
              ctx.strokeStyle = '#ffffff';
              ctx.lineWidth = 1.1;
              ctx.beginPath();
              ctx.arc(x + cellSize / 2, y + cellSize / 2, cellSize * 0.4, 0, Math.PI * 2);
              ctx.stroke();
            }
          }
        }
      }

      // Draw shrinking 3D pop-off cubes
      for (const pc of gameState.poppingCells) {
        const t = Math.min(1, pc.life / pc.maxLife);
        const s = 1 - t;
        if (s <= 0.05) continue;
        const pal = TOY_PALETTE[pc.color];
        const cx = boardX + (pc.col + 0.5) * cellSize;
        const cy = boardY + (pc.row + 0.5) * cellSize - Math.sin(t * Math.PI) * cellSize * 0.3;
        const sz = cellSize * s;
        ctx.save();
        ctx.globalAlpha = 1 - t * 0.65;
        ctx.fillStyle = pal.extrudeWall;
        ctx.beginPath();
        ctx.roundRect(cx - sz / 2, cy - sz / 2 + 2, sz, sz, Math.max(2, sz * 0.2));
        ctx.fill();
        ctx.fillStyle = pal.fill;
        ctx.beginPath();
        ctx.roundRect(cx - sz / 2, cy - sz / 2, sz, sz, Math.max(2, sz * 0.2));
        ctx.fill();
        ctx.restore();
      }

      // Draw expanding shockwave rings
      for (const sw of juice.shockwaves) {
        const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.85;
        ctx.strokeStyle = sw.color;
        ctx.lineWidth = Math.max(1.5, 4 * alpha);
        ctx.beginPath();
        ctx.arc(
          boardX + sw.x * cellSize,
          boardY + sw.y * cellSize,
          sw.radius * cellSize,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
        ctx.restore();
      }

      // Draw high-contrast 3D vinyl collectors or darts
      for (const ant of gameState.ants) {
        let gx: number;
        let gy: number;
        let angle: number;
        let isWalking = true;

        if (ant.phase === 'collecting') {
          const lastWp = ant.path[ant.path.length - 1] ?? {
            x: ant.targetCol + 0.5,
            y: ant.targetRow + 0.5,
          };
          const tx = ant.targetCol + 0.5;
          const ty = ant.targetRow + 0.5;
          gx = lerp(lastWp.x, tx, 0.35);
          gy = lerp(lastWp.y, ty, 0.35);
          angle = Math.atan2(ty - lastWp.y, tx - lastWp.x);
          isWalking = false;
        } else {
          const pt = samplePath(ant.path, ant.progress);
          gx = pt.x;
          gy = pt.y;
          angle = pt.angle;
        }

        const latPx = ant.lateralOffset * cellSize;
        const ax = boardX + gx * cellSize - Math.sin(angle) * latPx;
        const ay = boardY + gy * cellSize + Math.cos(angle) * latPx;
        const scale = Math.max(11, cellSize * 1.25);
        const pal = TOY_PALETTE[ant.color];
        const carrying = ant.phase === 'returning';
        const walkCycle = isWalking ? now * 0.028 : 0;
        const bobY = isWalking ? -Math.abs(Math.sin(walkCycle)) * 1.5 : 0;

        if (skin === 'balloons') {
          // Aerodynamic dart motion trail
          const backX = ax - Math.cos(angle) * cellSize * 1.4;
          const backY = ay - Math.sin(angle) * cellSize * 1.4;
          ctx.save();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
          ctx.lineWidth = 2.4;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(backX, backY);
          ctx.lineTo(ax, ay);
          ctx.stroke();
          ctx.restore();
          draw3DDart(ctx, ax, ay, angle, pal.fill, pal.shade, Math.max(10, cellSize * 0.95));
        } else {
          drawVinylCollector(
            ctx,
            skin,
            ax,
            ay + bobY,
            angle,
            ant.color,
            carrying,
            scale,
            walkCycle,
            now,
          );
        }
      }

      // Swiveling 3D Dock Turrets along the lower gallery rail in Balloon Pop mode
      if (skin === 'balloons') {
        for (let si = 0; si < gameState.slots.length; si++) {
          const sl = gameState.slots[si];
          if (!sl || sl.remaining <= 0) continue;
          const turretX = boardX + ((si + 0.5) / Math.max(1, gameState.maxSlots)) * gridW;
          const turretY = nestY - 2;
          const activeDart = gameState.ants.find((a) => a.slotIndex === si);
          let aimAngle = -Math.PI / 2;
          let recoil = 0;
          if (activeDart) {
            const tx = boardX + (activeDart.targetCol + 0.5) * cellSize;
            const ty = boardY + (activeDart.targetRow + 0.5) * cellSize;
            aimAngle = Math.atan2(ty - turretY, tx - turretX);
            if (activeDart.progress < 0.25) {
              recoil = 1 - activeDart.progress / 0.25;
            }
          }
          draw3DTurretOnRail(ctx, turretX, turretY, aimAngle, sl.color, recoil, 12);
        }
      }

      // Draw pop particles
      for (const p of gameState.particles) {
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        const px = boardX + p.x * cellSize;
        const py = boardY + p.y * cellSize;
        ctx.beginPath();
        ctx.arc(px, py, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      ctx.restore();
      rafId = requestAnimationFrame(render);
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [gameState, juice]);

  const handleClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (gameState.activeMode !== 'clearColor' || !onSelectColorFromBoard) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { boardX, boardY, cellSize } = layoutRef.current;
    const col = Math.floor((x - boardX) / cellSize);
    const row = Math.floor((y - boardY) / cellSize);
    if (row >= 0 && row < gameState.rows && col >= 0 && col < gameState.cols) {
      const color = gameState.grid[row][col];
      if (color) {
        onSelectColorFromBoard(color);
      }
    }
  };

  return (
    <canvas
      ref={canvasRef}
      onClick={handleClick}
      className={`board-canvas ${gameState.activeMode === 'clearColor' ? 'cursor-crosshair' : ''}`}
    />
  );
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function draw3DDart(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  angle: number,
  dartColor: string,
  dartShade: string,
  scale: number,
) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(angle);

  ctx.fillStyle = dartShade;
  ctx.beginPath();
  ctx.moveTo(-scale * 0.7, 0);
  ctx.lineTo(-scale * 1.0, -scale * 0.38);
  ctx.lineTo(-scale * 0.35, -scale * 0.12);
  ctx.lineTo(-scale * 0.35, scale * 0.12);
  ctx.lineTo(-scale * 1.0, scale * 0.38);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = dartColor;
  ctx.fillRect(-scale * 0.55, -scale * 0.11, scale * 0.9, scale * 0.22);

  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(scale * 0.35, -scale * 0.15);
  ctx.lineTo(scale * 0.88, 0);
  ctx.lineTo(scale * 0.35, scale * 0.15);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}
