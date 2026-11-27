import type { SkinId } from '../game/types';

export interface BoardLayoutMetrics {
  nestAreaH: number;
  cellSize: number;
  gridW: number;
  gridH: number;
  boardX: number;
  boardY: number;
  nestX: number;
  nestY: number;
}

/** Shared pixel-exact board geometry used by both 2D BoardCanvas and 3D AntSwarm3DOverlay. */
export function computeBoardLayout(
  cssW: number,
  cssH: number,
  rows: number,
  cols: number,
  skin: SkinId,
): BoardLayoutMetrics {
  const nestAreaH = skin === 'ants' ? 42 : 34;
  const pad = 8;
  const availW = cssW - pad * 2 - 18;
  const availH = cssH - pad * 2 - nestAreaH - 12;
  const cellSize = Math.max(
    6,
    Math.floor(Math.min(availW / Math.max(1, cols), availH / Math.max(1, rows))),
  );
  const gridW = cellSize * cols;
  const gridH = cellSize * rows;
  const boardX = Math.floor((cssW - gridW) / 2);
  const boardY = Math.floor((cssH - nestAreaH - gridH) / 2);
  const nestX = boardX + gridW / 2;
  const nestY = boardY + gridH + (skin === 'ants' ? 26 : 22);

  return {
    nestAreaH,
    cellSize,
    gridW,
    gridH,
    boardX,
    boardY,
    nestX,
    nestY,
  };
}
