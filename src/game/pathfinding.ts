import type { CrateBlocker, ExposureMode, Grid } from './types';

export interface Waypoint {
  /** Grid-space coordinate: col in [-1 .. cols], row in [-1 .. rows] (center of cell is col+0.5, row+0.5) */
  x: number;
  y: number;
}

/**
 * Finds a shortest path through EMPTY space (the 1-cell border ring around the grid
 * plus any cleared `null` cells) from a start point to a goal point.
 * Coordinates are in grid-cell space where cell (r, c) spans [c, c+1] x [r, r+1],
 * and the outer walkable border ring is r = -1, r = rows, c = -1, c = cols.
 */
export function findCrawlPath(
  grid: Grid,
  startRow: number,
  startCol: number,
  goalRow: number,
  goalCol: number,
  mode: ExposureMode = 'perimeter',
  crates: CrateBlocker[] = [],
): Waypoint[] {
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;

  const blockedByCrate = new Set<string>();
  for (const crate of crates) {
    if (crate.hp > 0) {
      blockedByCrate.add(`${crate.row},${crate.col}`);
    }
  }

  // Padded grid dimensions: index (r + 1, c + 1) covers r in [-1..rows], c in [-1..cols]
  const pRows = rows + 2;
  const pCols = cols + 2;

  const isWalkable = (pr: number, pc: number): boolean => {
    if (pr < 0 || pr >= pRows || pc < 0 || pc >= pCols) return false;
    const gr = pr - 1;
    const gc = pc - 1;
    // Outer ring is always walkable
    if (gr < 0 || gr >= rows || gc < 0 || gc >= cols) return true;
    if (blockedByCrate.size > 0 && blockedByCrate.has(`${gr},${gc}`)) return false;
    return grid[gr][gc] === null;
  };

  const clampR = (r: number) => Math.max(0, Math.min(pRows - 1, r + 1));
  const clampC = (c: number) => Math.max(0, Math.min(pCols - 1, c + 1));

  const sr = clampR(startRow);
  const sc = clampC(startCol);
  const tr = clampR(goalRow);
  const tc = clampC(goalCol);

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

  const total = pRows * pCols;
  const visited = new Uint8Array(total);
  const parent = new Int32Array(total).fill(-1);

  const startIdx = sr * pCols + sc;
  const goalIdx = tr * pCols + tc;

  // If goal is a solid block, stop at the closest walkable neighbor adjacent to goal
  const goalIsSolid = !isWalkable(tr, tc);

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  visited[startIdx] = 1;
  queue[tail++] = startIdx;

  let reachedIdx = -1;

  while (head < tail) {
    const cur = queue[head++];
    const cr = Math.floor(cur / pCols);
    const cc = cur % pCols;

    if (!goalIsSolid && cur === goalIdx) {
      reachedIdx = cur;
      break;
    }

    for (const [dr, dc] of dirs) {
      const nr = cr + dr;
      const nc = cc + dc;
      if (nr < 0 || nr >= pRows || nc < 0 || nc >= pCols) continue;
      const nIdx = nr * pCols + nc;

      if (goalIsSolid && nIdx === goalIdx) {
        reachedIdx = cur;
        head = tail;
        break;
      }

      if (!visited[nIdx] && isWalkable(nr, nc)) {
        visited[nIdx] = 1;
        parent[nIdx] = cur;
        queue[tail++] = nIdx;
      }
    }
  }

  if (reachedIdx === -1) {
    return [
      { x: startCol + 0.5, y: startRow + 0.5 },
      { x: goalCol + 0.5, y: goalRow + 0.5 },
    ];
  }

  const raw: Waypoint[] = [];
  let cur = reachedIdx;
  while (cur !== -1) {
    const pr = Math.floor(cur / pCols);
    const pc = cur % pCols;
    raw.push({ x: pc - 1 + 0.5, y: pr - 1 + 0.5 });
    cur = parent[cur];
  }
  raw.reverse();

  // Compress collinear intermediate points
  if (raw.length <= 2) return raw;
  const simplified: Waypoint[] = [raw[0]];
  for (let i = 1; i < raw.length - 1; i++) {
    const prev = simplified[simplified.length - 1];
    const curr = raw[i];
    const next = raw[i + 1];
    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    if (Math.abs(dx1 * dy2 - dy1 * dx2) > 0.001) {
      simplified.push(curr);
    }
  }
  simplified.push(raw[raw.length - 1]);
  return simplified;
}

/**
 * Evaluates position and facing angle along a polyline of Waypoints for t in [0, 1].
 */
export function samplePath(
  path: Waypoint[],
  t: number,
): { x: number; y: number; angle: number } {
  if (path.length === 0) return { x: 0, y: 0, angle: 0 };
  if (path.length === 1) return { x: path[0].x, y: path[0].y, angle: -Math.PI / 2 };

  const clamped = Math.max(0, Math.min(1, t));
  let totalLen = 0;
  const segLens: number[] = [];
  for (let i = 0; i < path.length - 1; i++) {
    const len = Math.hypot(path[i + 1].x - path[i].x, path[i + 1].y - path[i].y);
    segLens.push(len);
    totalLen += len;
  }

  if (totalLen < 0.0001) {
    return { x: path[0].x, y: path[0].y, angle: -Math.PI / 2 };
  }

  let targetDist = clamped * totalLen;
  for (let i = 0; i < segLens.length; i++) {
    const len = segLens[i];
    if (targetDist <= len || i === segLens.length - 1) {
      const localT = len > 0.0001 ? targetDist / len : 0;
      const a = path[i];
      const b = path[i + 1];
      return {
        x: a.x + (b.x - a.x) * localT,
        y: a.y + (b.y - a.y) * localT,
        angle: Math.atan2(b.y - a.y, b.x - a.x),
      };
    }
    targetDist -= len;
  }

  const last = path[path.length - 1];
  const prev = path[path.length - 2];
  return {
    x: last.x,
    y: last.y,
    angle: Math.atan2(last.y - prev.y, last.x - prev.x),
  };
}

export function pathLength(path: Waypoint[]): number {
  let len = 0;
  for (let i = 0; i < path.length - 1; i++) {
    len += Math.hypot(path[i + 1].x - path[i].x, path[i + 1].y - path[i].y);
  }
  return len;
}
