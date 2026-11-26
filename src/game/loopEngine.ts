import { findLinkedPartner } from './engine';
import { cellKey } from './exposure';
import { getLevel } from './levels';
import { TOY_PALETTE } from '../render/palette';
import type {
  ColorId,
  DifficultyTier,
  GameStatus,
  Grid,
  PopParticle,
  PoppingCell,
  SlotBox,
  SupplyColumns,
} from './types';

export interface ConveyorShooter {
  id: string;
  color: ColorId;
  ammo: number;
  maxAmmo: number;
  /** Clockwise progress around the 4 edges [0 .. 1) */
  loopPos: number;
  lastCellFired: string;
  fireCooldown: number;
  recoil: number;
}

export interface LoopProjectile {
  id: string;
  color: ColorId;
  fromX: number;
  fromY: number;
  targetRow: number;
  targetCol: number;
  progress: number;
}

export interface LoopEdgeShield {
  edge: 'top' | 'left' | 'right';
  hp: number;
  maxHp: number;
}

export interface LoopGameState {
  skin: 'loop';
  difficulty: DifficultyTier;
  levelNumber: number;
  levelName: string;
  grid: Grid;
  iceGrid: boolean[][];
  edgeShields: LoopEdgeShield[];
  rows: number;
  cols: number;
  totalPixels: number;
  clearedPixels: number;
  columns: SupplyColumns;
  slots: (SlotBox | null)[];
  maxSlots: number;
  extraSlotUsed: boolean;
  conveyorShooters: ConveyorShooter[];
  maxConveyor: number;
  projectiles: LoopProjectile[];
  particles: PopParticle[];
  poppingCells: PoppingCell[];
  reservedKeys: Set<string>;
  activeMode: 'normal' | 'pickAny' | 'clearColor';
  status: GameStatus;
}

let uidSeq = 1;
function uid(prefix: string): string {
  return `${prefix}_${uidSeq++}`;
}

export function createLoopLevel(
  levelNumber: number,
  difficulty: DifficultyTier = 'standard',
): LoopGameState {
  const def = getLevel(levelNumber, 'perimeter', 'loop', difficulty);
  const grid = def.grid.map((row) => [...row]);
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;

  let totalPixels = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== null) totalPixels++;
    }
  }

  const iceGrid = def.iceGrid
    ? def.iceGrid.map((r) => [...r])
    : grid.map((r) => r.map(() => false));

  // Keep Relaxed & early Standard unlinked; enable progressive tethers on Standard Lv 3+ & Master
  const keepLinks =
    difficulty === 'master' || (difficulty === 'standard' && levelNumber >= 3);

  const columns: SupplyColumns = [
    def.columns[0].map((b) => ({
      ...b,
      linkedGroupId: keepLinks ? b.linkedGroupId : undefined,
    })),
    def.columns[1].map((b) => ({
      ...b,
      linkedGroupId: keepLinks ? b.linkedGroupId : undefined,
    })),
    def.columns[2].map((b) => ({
      ...b,
      linkedGroupId: keepLinks ? b.linkedGroupId : undefined,
    })),
    def.columns[3].map((b) => ({
      ...b,
      linkedGroupId: keepLinks ? b.linkedGroupId : undefined,
    })),
  ];

  // Directional breakable edge shields force orbital spacing & look-ahead
  const edgeShields: LoopEdgeShield[] =
    difficulty === 'relaxed'
      ? []
      : difficulty === 'standard'
        ? levelNumber >= 4
          ? [{ edge: 'top', hp: 10, maxHp: 10 }]
          : []
        : levelNumber >= 2
          ? [
              { edge: 'top', hp: 8, maxHp: 8 },
              { edge: 'right', hp: 14, maxHp: 14 },
            ]
          : [];

  const maxSlots = difficulty === 'relaxed' ? 6 : difficulty === 'master' ? 4 : 5;

  return {
    skin: 'loop',
    difficulty,
    levelNumber: def.levelNumber,
    levelName: def.name,
    grid,
    iceGrid,
    edgeShields,
    rows,
    cols,
    totalPixels,
    clearedPixels: 0,
    columns,
    slots: Array.from({ length: maxSlots }, () => null),
    maxSlots,
    extraSlotUsed: false,
    conveyorShooters: [],
    maxConveyor: 5,
    projectiles: [],
    particles: [],
    poppingCells: [],
    reservedKeys: new Set<string>(),
    activeMode: 'normal',
    status: 'playing',
  };
}

export function canLaunchLoopBox(
  state: LoopGameState,
  colIndex: number,
  rowIndex = 0,
): boolean {
  if (state.status !== 'playing') return false;
  if (colIndex < 0 || colIndex >= 4) return false;
  const col = state.columns[colIndex];
  if (!col || rowIndex < 0 || rowIndex >= col.length) return false;

  if (state.activeMode !== 'pickAny' && rowIndex !== 0) {
    return false;
  }

  const box = col[rowIndex];
  const freeConveyor = state.maxConveyor - state.conveyorShooters.length;

  if (box.linkedGroupId) {
    const partner = findLinkedPartner(
      state.columns,
      colIndex,
      rowIndex,
      box.linkedGroupId,
    );
    if (partner) {
      if (state.activeMode !== 'pickAny' && partner.row !== 0) {
        return false;
      }
      return freeConveyor >= 2;
    }
  }

  return freeConveyor >= 1;
}

export function launchFromQueue(
  state: LoopGameState,
  colIndex: number,
  rowIndex = 0,
): boolean {
  if (!canLaunchLoopBox(state, colIndex, rowIndex)) return false;

  const picked = state.columns[colIndex][rowIndex];
  const partner = picked.linkedGroupId
    ? findLinkedPartner(state.columns, colIndex, rowIndex, picked.linkedGroupId)
    : null;

  state.columns[colIndex].splice(rowIndex, 1);
  if (partner) {
    const adjRow =
      partner.col === colIndex && partner.row > rowIndex
        ? partner.row - 1
        : partner.row;
    state.columns[partner.col].splice(adjRow, 1);
  }

  state.conveyorShooters.push({
    id: picked.id,
    color: picked.color,
    ammo: picked.count,
    maxAmmo: picked.count,
    loopPos: 0,
    lastCellFired: '',
    fireCooldown: 0,
    recoil: 0,
  });

  if (partner) {
    state.conveyorShooters.push({
      id: partner.box.id,
      color: partner.box.color,
      ammo: partner.box.count,
      maxAmmo: partner.box.count,
      loopPos: 0.045,
      lastCellFired: '',
      fireCooldown: 0,
      recoil: 0,
    });
  }

  if (state.activeMode === 'pickAny') {
    state.activeMode = 'normal';
  }

  return true;
}

export function launchFromSlot(state: LoopGameState, slotIndex: number): boolean {
  if (state.status !== 'playing') return false;
  if (state.conveyorShooters.length >= state.maxConveyor) return false;
  const slot = state.slots[slotIndex];
  if (!slot || slot.remaining <= 0) return false;

  state.slots[slotIndex] = null;
  state.conveyorShooters.push({
    id: slot.id,
    color: slot.color,
    ammo: slot.remaining,
    maxAmmo: slot.maxCount,
    loopPos: 0,
    lastCellFired: '',
    fireCooldown: 0,
    recoil: 0,
  });
  return true;
}

/** Computes grid-space (x, y) on the outer track and ray target along current edge. */
export function getShooterLoopGeometry(
  loopPos: number,
  rows: number,
  cols: number,
): {
  x: number;
  y: number;
  angle: number;
  edge: 'bottom' | 'left' | 'top' | 'right';
  laneIndex: number;
} {
  const p = ((loopPos % 1) + 1) % 1;
  const margin = 1.15;

  if (p < 0.25) {
    const f = p / 0.25;
    const x = cols * (1 - f);
    const col = Math.max(0, Math.min(cols - 1, Math.floor(x)));
    return { x, y: rows + margin, angle: -Math.PI / 2, edge: 'bottom', laneIndex: col };
  }
  if (p < 0.5) {
    const f = (p - 0.25) / 0.25;
    const y = rows * (1 - f);
    const row = Math.max(0, Math.min(rows - 1, Math.floor(y)));
    return { x: -margin, y, angle: 0, edge: 'left', laneIndex: row };
  }
  if (p < 0.75) {
    const f = (p - 0.5) / 0.25;
    const x = cols * f;
    const col = Math.max(0, Math.min(cols - 1, Math.floor(x)));
    return { x, y: -margin, angle: Math.PI / 2, edge: 'top', laneIndex: col };
  }
  const f = (p - 0.75) / 0.25;
  const y = rows * f;
  const row = Math.max(0, Math.min(rows - 1, Math.floor(y)));
  return { x: cols + margin, y, angle: Math.PI, edge: 'right', laneIndex: row };
}

function findEdgeRayTarget(
  grid: Grid,
  edge: 'bottom' | 'left' | 'top' | 'right',
  laneIndex: number,
  rows: number,
  cols: number,
  shields: LoopEdgeShield[] = [],
): { row: number; col: number; color: ColorId } | null {
  if (shields.some((s) => s.edge === edge && s.hp > 0)) {
    return null;
  }
  if (edge === 'bottom') {
    for (let r = rows - 1; r >= 0; r--) {
      const val = grid[r][laneIndex];
      if (val !== null) return { row: r, col: laneIndex, color: val };
    }
  } else if (edge === 'top') {
    for (let r = 0; r < rows; r++) {
      const val = grid[r][laneIndex];
      if (val !== null) return { row: r, col: laneIndex, color: val };
    }
  } else if (edge === 'left') {
    for (let c = 0; c < cols; c++) {
      const val = grid[laneIndex][c];
      if (val !== null) return { row: laneIndex, col: c, color: val };
    }
  } else {
    for (let c = cols - 1; c >= 0; c--) {
      const val = grid[laneIndex][c];
      if (val !== null) return { row: laneIndex, col: c, color: val };
    }
  }
  return null;
}

export function getEdgeExposedColors(state: LoopGameState): Set<ColorId> {
  const colors = new Set<ColorId>();
  for (let c = 0; c < state.cols; c++) {
    const b = findEdgeRayTarget(
      state.grid,
      'bottom',
      c,
      state.rows,
      state.cols,
      state.edgeShields,
    );
    if (b) colors.add(b.color);
    const t = findEdgeRayTarget(
      state.grid,
      'top',
      c,
      state.rows,
      state.cols,
      state.edgeShields,
    );
    if (t) colors.add(t.color);
  }
  for (let r = 0; r < state.rows; r++) {
    const l = findEdgeRayTarget(
      state.grid,
      'left',
      r,
      state.rows,
      state.cols,
      state.edgeShields,
    );
    if (l) colors.add(l.color);
    const rt = findEdgeRayTarget(
      state.grid,
      'right',
      r,
      state.rows,
      state.cols,
      state.edgeShields,
    );
    if (rt) colors.add(rt.color);
  }
  return colors;
}

function refreshLoopBlockedSlots(state: LoopGameState): void {
  const edgeColors = getEdgeExposedColors(state);
  for (const s of state.slots) {
    if (!s) continue;
    s.isBlocked = s.remaining > 0 && !edgeColors.has(s.color);
  }
}

export interface LoopTickEvents {
  popped: number;
  iceCracked: number;
  shieldBroken: number;
  won: boolean;
  jammed: boolean;
}

export function tickLoopGame(
  state: LoopGameState,
  dtSeconds: number,
  speedMultiplier: number,
): LoopTickEvents {
  const events: LoopTickEvents = {
    popped: 0,
    iceCracked: 0,
    shieldBroken: 0,
    won: false,
    jammed: false,
  };
  const dt = Math.min(dtSeconds, 0.05) * speedMultiplier;

  // Update particles & popping cells
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    p.life += dt;
    if (p.life >= p.maxLife) state.particles.splice(i, 1);
  }

  for (let i = state.poppingCells.length - 1; i >= 0; i--) {
    const pc = state.poppingCells[i];
    pc.life += dt;
    if (pc.life >= pc.maxLife) state.poppingCells.splice(i, 1);
  }

  if (state.status !== 'playing') return events;

  // Update projectiles
  for (let i = state.projectiles.length - 1; i >= 0; i--) {
    const proj = state.projectiles[i];
    proj.progress += dt * 7.8;
    if (proj.progress >= 1) {
      const key = cellKey(proj.targetRow, proj.targetCol);
      state.reservedKeys.delete(key);
      if (state.grid[proj.targetRow]?.[proj.targetCol] === proj.color) {
        if (state.iceGrid[proj.targetRow]?.[proj.targetCol]) {
          state.iceGrid[proj.targetRow][proj.targetCol] = false;
          events.iceCracked++;
          for (let k = 0; k < 4; k++) {
            const ang = (Math.PI * 2 * k) / 4 + Math.random() * 0.5;
            state.particles.push({
              x: proj.targetCol + 0.5,
              y: proj.targetRow + 0.5,
              vx: Math.cos(ang) * 32,
              vy: Math.sin(ang) * 32 - 14,
              color: '#bae6fd',
              size: 2.5,
              life: 0,
              maxLife: 0.28,
            });
          }
        } else {
          state.grid[proj.targetRow][proj.targetCol] = null;
          state.clearedPixels++;
          events.popped++;
          state.poppingCells.push({
            row: proj.targetRow,
            col: proj.targetCol,
            color: proj.color,
            life: 0,
            maxLife: 0.15,
          });
          const hex = TOY_PALETTE[proj.color].fill;
          for (let k = 0; k < 4; k++) {
            const ang = (Math.PI * 2 * k) / 4 + Math.random() * 0.5;
            state.particles.push({
              x: proj.targetCol + 0.5,
              y: proj.targetRow + 0.5,
              vx: Math.cos(ang) * 36,
              vy: Math.sin(ang) * 36 - 14,
              color: hex,
              size: 2.5,
              life: 0,
              maxLife: 0.3,
            });
          }
          // Every popped outer voxel chips active edge shields
          for (const sh of state.edgeShields) {
            if (sh.hp > 0) {
              sh.hp--;
              if (sh.hp === 0) {
                events.shieldBroken++;
              }
            }
          }
        }
      }
      state.projectiles.splice(i, 1);
    }
  }

  // Advance shooters along the loop
  const lapSpeed = state.difficulty === 'master' ? 0.175 : 0.155;
  for (let i = state.conveyorShooters.length - 1; i >= 0; i--) {
    const s = state.conveyorShooters[i];
    s.loopPos += dt * lapSpeed;
    s.fireCooldown = Math.max(0, s.fireCooldown - dt);
    s.recoil = Math.max(0, (s.recoil ?? 0) - dt * 7);

    if (s.loopPos >= 1) {
      state.conveyorShooters.splice(i, 1);
      if (s.ammo > 0) {
        const freeIdx = state.slots.findIndex((sl) => sl === null);
        if (freeIdx !== -1) {
          state.slots[freeIdx] = {
            id: s.id,
            color: s.color,
            remaining: s.ammo,
            maxCount: s.maxAmmo,
          };
        } else {
          state.status = 'jammed';
          events.jammed = true;
          refreshLoopBlockedSlots(state);
          return events;
        }
      }
      continue;
    }

    if (s.ammo > 0 && s.fireCooldown <= 0) {
      const geo = getShooterLoopGeometry(s.loopPos, state.rows, state.cols);
      const target = findEdgeRayTarget(
        state.grid,
        geo.edge,
        geo.laneIndex,
        state.rows,
        state.cols,
        state.edgeShields,
      );
      if (target && target.color === s.color) {
        const key = cellKey(target.row, target.col);
        if (!state.reservedKeys.has(key) && s.lastCellFired !== key) {
          state.reservedKeys.add(key);
          s.lastCellFired = key;
          s.ammo--;
          s.fireCooldown = 0.05;
          s.recoil = 1;
          state.projectiles.push({
            id: uid('lp'),
            color: s.color,
            fromX: geo.x,
            fromY: geo.y,
            targetRow: target.row,
            targetCol: target.col,
            progress: 0,
          });
        }
      }
    }
  }

  refreshLoopBlockedSlots(state);

  if (state.clearedPixels >= state.totalPixels && state.projectiles.length === 0) {
    state.status = 'won';
    events.won = true;
    return events;
  }

  // Check jam: all slots full, nothing on loop, and none can hit any open edge pixel
  const allFull = state.slots.every((sl) => sl !== null);
  if (allFull && state.conveyorShooters.length === 0 && state.projectiles.length === 0) {
    const edgeColors = getEdgeExposedColors(state);
    const anyUsable = state.slots.some((sl) => sl && edgeColors.has(sl.color));
    if (!anyUsable) {
      state.status = 'jammed';
      events.jammed = true;
    }
  }

  return events;
}

export function applyLoopExtraSlot(state: LoopGameState): boolean {
  if (state.extraSlotUsed) return false;
  state.extraSlotUsed = true;
  state.maxSlots++;
  state.slots.push(null);
  if (state.status === 'jammed') state.status = 'playing';
  refreshLoopBlockedSlots(state);
  return true;
}

export function applyLoopShuffle(state: LoopGameState): boolean {
  const unlinked: typeof state.columns[0] = [];
  const positions: { col: number; row: number }[] = [];
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < state.columns[c].length; r++) {
      const box = state.columns[c][r];
      if (!box.linkedGroupId) {
        unlinked.push(box);
        positions.push({ col: c, row: r });
      }
    }
  }
  if (unlinked.length < 2) return false;
  for (let i = unlinked.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [unlinked[i], unlinked[j]] = [unlinked[j], unlinked[i]];
  }
  for (let i = 0; i < positions.length; i++) {
    state.columns[positions[i].col][positions[i].row] = unlinked[i];
  }
  return true;
}

export function applyLoopClearColor(state: LoopGameState, color: ColorId): boolean {
  let cleared = false;
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      if (state.grid[r][c] === color) {
        state.grid[r][c] = null;
        state.iceGrid[r][c] = false;
        state.clearedPixels++;
        state.reservedKeys.delete(cellKey(r, c));
        for (const sh of state.edgeShields) {
          if (sh.hp > 0) sh.hp--;
        }
        cleared = true;
      }
    }
  }
  for (let i = 0; i < state.slots.length; i++) {
    if (state.slots[i]?.color === color) {
      state.slots[i] = null;
      cleared = true;
    }
  }
  state.conveyorShooters = state.conveyorShooters.filter((s) => s.color !== color);
  for (let c = 0; c < 4; c++) {
    for (let r = state.columns[c].length - 1; r >= 0; r--) {
      const b = state.columns[c][r];
      if (b.color === color) {
        if (b.linkedGroupId) {
          const partner = findLinkedPartner(state.columns, c, r, b.linkedGroupId);
          if (partner) partner.box.linkedGroupId = undefined;
        }
        state.columns[c].splice(r, 1);
        cleared = true;
      }
    }
  }
  state.activeMode = 'normal';
  if (state.clearedPixels >= state.totalPixels) {
    state.status = 'won';
  } else if (state.status === 'jammed') {
    state.status = 'playing';
  }
  refreshLoopBlockedSlots(state);
  return cleared;
}
