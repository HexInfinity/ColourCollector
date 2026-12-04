import type { ColorId, CrateBlocker, ExposureMode, Grid } from './types';

export interface CellCoord {
  row: number;
  col: number;
  color: ColorId;
}

export function cellKey(row: number, col: number): string {
  return `${row},${col}`;
}

/**
 * Returns all non-null cells that are currently targetable:
 * - 'perimeter': reachable from the outside border through empty cells (4-way BFS).
 * - 'frontOnly': only the front-most (bottom-most) non-null cell in each column
 *   with nothing in front of it (used by Balloon & Darts mode).
 */
export function getExposedCells(
  grid: Grid,
  mode: ExposureMode = 'perimeter',
  crates: CrateBlocker[] = [],
  streamGrid?: boolean[][],
  streamUnlocked = true,
): CellCoord[] {
  const rows = grid.length;
  if (rows === 0) return [];
  const cols = grid[0].length;
  if (cols === 0) return [];

  const crateSet = new Set<string>();
  for (const crate of crates) {
    if (crate.hp > 0) {
      crateSet.add(cellKey(crate.row, crate.col));
    }
  }
  const hasCrate = (r: number, c: number) =>
    crateSet.size > 0 && crateSet.has(cellKey(r, c));
  const hasStream = (r: number, c: number) =>
    !streamUnlocked && Boolean(streamGrid?.[r]?.[c]);

  if (mode === 'frontOnly') {
    const front: CellCoord[] = [];
    for (let c = 0; c < cols; c++) {
      for (let r = rows - 1; r >= 0; r--) {
        if (hasCrate(r, c)) break;
        const val = grid[r][c];
        if (val !== null) {
          front.push({ row: r, col: c, color: val });
          break;
        }
      }
    }
    return front;
  }

  const visitedEmpty = Array.from({ length: rows }, () => new Uint8Array(cols));
  const exposedAdded = Array.from({ length: rows }, () => new Uint8Array(cols));
  const queue: [number, number][] = [];
  const exposed: CellCoord[] = [];

  const trySeed = (r: number, c: number) => {
    if (hasCrate(r, c) || hasStream(r, c)) return;
    const val = grid[r][c];
    if (val === null) {
      if (!visitedEmpty[r][c]) {
        visitedEmpty[r][c] = 1;
        queue.push([r, c]);
      }
    } else if (!exposedAdded[r][c]) {
      exposedAdded[r][c] = 1;
      exposed.push({ row: r, col: c, color: val });
    }
  };

  // Seed all 4 outer borders
  for (let c = 0; c < cols; c++) {
    trySeed(0, c);
    trySeed(rows - 1, c);
  }
  for (let r = 1; r < rows - 1; r++) {
    trySeed(r, 0);
    trySeed(r, cols - 1);
  }

  const dirs =
    mode === 'perimeter8'
      ? [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
          [-1, -1],
          [-1, 1],
          [1, -1],
          [1, 1],
        ]
      : [
          [-1, 0],
          [1, 0],
          [0, -1],
          [0, 1],
        ];

  let head = 0;
  while (head < queue.length) {
    const [r, c] = queue[head++];
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= rows || nc < 0 || nc >= cols) continue;
      if (hasCrate(nr, nc) || hasStream(nr, nc)) continue;
      const val = grid[nr][nc];
      if (val === null) {
        if (!visitedEmpty[nr][nc]) {
          visitedEmpty[nr][nc] = 1;
          queue.push([nr, nc]);
        }
      } else if (!exposedAdded[nr][nc]) {
        exposedAdded[nr][nc] = 1;
        exposed.push({ row: nr, col: nc, color: val });
      }
    }
  }

  return exposed;
}

export function getExposedSet(
  grid: Grid,
  mode: ExposureMode = 'perimeter',
  crates: CrateBlocker[] = [],
  streamGrid?: boolean[][],
  streamUnlocked = true,
): Set<string> {
  const cells = getExposedCells(grid, mode, crates, streamGrid, streamUnlocked);
  const set = new Set<string>();
  for (const cell of cells) {
    set.add(cellKey(cell.row, cell.col));
  }
  return set;
}
