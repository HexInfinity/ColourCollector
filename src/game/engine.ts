import { cellKey, getExposedCells } from './exposure';
import { PALETTE } from './palette';
import { findCrawlPath, pathLength } from './pathfinding';
import type {
  AntAgent,
  ColorId,
  CrateBlocker,
  DifficultyTier,
  ExposureMode,
  GameState,
  LevelDefinition,
  PathPoint,
  PopParticle,
  QueueBox,
  SkinId,
  SlotBox,
  SupplyColumns,
} from './types';

export function getExposureModeForSkin(skin: SkinId): ExposureMode {
  if (skin === 'balloons') return 'frontOnly';
  if (skin === 'nanobots') return 'perimeter8';
  return 'perimeter';
}

let nextEntityId = 1;
function uid(prefix: string): string {
  return `${prefix}_${nextEntityId++}`;
}

export function createGameState(
  level: LevelDefinition,
  skin: SkinId = 'ants',
  difficulty: DifficultyTier = level.difficulty ?? 'standard',
): GameState {
  const grid = level.grid.map((row) => [...row]);
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;

  let totalPixels = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (grid[r][c] !== null) totalPixels++;
    }
  }

  const columns: SupplyColumns = [
    level.columns[0].map((b) => ({ ...b })),
    level.columns[1].map((b) => ({ ...b })),
    level.columns[2].map((b) => ({ ...b })),
    level.columns[3].map((b) => ({ ...b })),
  ];

  const iceGrid = level.iceGrid
    ? level.iceGrid.map((row) => [...row])
    : grid.map((row) => row.map(() => false));
  const crates: CrateBlocker[] = level.crates
    ? level.crates.map((crate) => ({ ...crate }))
    : [];

  const maxSlots = difficulty === 'relaxed' ? 6 : difficulty === 'master' ? 4 : 5;
  return {
    levelNumber: level.levelNumber,
    levelName: level.name,
    skin,
    difficulty,
    exposureMode: getExposureModeForSkin(skin),
    grid,
    iceGrid,
    crates,
    streamGrid: level.streamGrid ? level.streamGrid.map((row) => [...row]) : undefined,
    conduit: level.conduit ? { ...level.conduit } : null,
    streamUnlocked: !level.conduit,
    rows,
    cols,
    totalPixels,
    clearedPixels: 0,
    columns,
    slots: Array.from({ length: maxSlots }, () => null),
    maxSlots,
    extraSlotUsed: false,
    activeMode: 'normal',
    ants: [],
    particles: [],
    poppingCells: [],
    reservedKeys: new Set<string>(),
    status: 'playing',
    dispatchCooldowns: Array.from({ length: maxSlots }, () => 0),
    antSpawnSeq: 0,
  };
}

function refreshSlotBlockedFlags(state: GameState): void {
  const exposed = getExposedCells(
    state.grid,
    state.exposureMode,
    state.crates,
    state.streamGrid,
    state.streamUnlocked ?? true,
  );
  const exposedColors = new Set(exposed.map((c) => c.color));
  for (let i = 0; i < state.slots.length; i++) {
    const slot = state.slots[i];
    if (!slot) continue;
    if (slot.remaining <= 0) {
      slot.isBlocked = false;
      continue;
    }
    const hasOutbound = state.ants.some(
      (a) => a.slotIndex === i && a.phase !== 'returning',
    );
    slot.isBlocked = !hasOutbound && !exposedColors.has(slot.color);
  }
}

export function countFreeSlots(state: GameState): number {
  let free = 0;
  for (const s of state.slots) {
    if (s === null) free++;
  }
  return free;
}

export function findLinkedGroup(
  columns: SupplyColumns,
  linkedGroupId: string,
): { col: number; row: number; box: QueueBox }[] {
  const members: { col: number; row: number; box: QueueBox }[] = [];
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < columns[c].length; r++) {
      const box = columns[c][r];
      if (box.linkedGroupId === linkedGroupId) {
        members.push({ col: c, row: r, box });
      }
    }
  }
  return members;
}

export function findLinkedPartner(
  columns: SupplyColumns,
  colIndex: number,
  rowIndex: number,
  linkedGroupId: string,
): { col: number; row: number; box: QueueBox } | null {
  for (const m of findLinkedGroup(columns, linkedGroupId)) {
    if (m.col !== colIndex || m.row !== rowIndex) return m;
  }
  return null;
}

function findContiguousEmptyStart(slots: (SlotBox | null)[], needed: number): number {
  let run = 0;
  for (let i = 0; i < slots.length; i++) {
    if (slots[i] === null) {
      run++;
      if (run >= needed) return i - needed + 1;
    } else {
      run = 0;
    }
  }
  return -1;
}

/** Compacts occupied dock slots to the left while keeping ant.slotIndex & cooldowns in sync. */
function compactDockSlots(state: GameState): void {
  const newSlots: (SlotBox | null)[] = Array.from({ length: state.slots.length }, () => null);
  const newCooldowns: number[] = Array.from({ length: state.dispatchCooldowns.length }, () => 0);
  const indexMap = new Map<number, number>();
  let writeIdx = 0;

  for (let i = 0; i < state.slots.length; i++) {
    const s = state.slots[i];
    if (s !== null) {
      indexMap.set(i, writeIdx);
      newSlots[writeIdx] = s;
      newCooldowns[writeIdx] = state.dispatchCooldowns[i] ?? 0;
      writeIdx++;
    }
  }

  state.slots = newSlots;
  state.dispatchCooldowns = newCooldowns;
  for (const ant of state.ants) {
    const mapped = indexMap.get(ant.slotIndex);
    if (mapped !== undefined) {
      ant.slotIndex = mapped;
    }
  }
}

export function canPickBox(
  state: GameState,
  colIndex: number,
  rowIndex: number,
): boolean {
  if (state.status !== 'playing') return false;
  if (colIndex < 0 || colIndex >= 4) return false;
  const col = state.columns[colIndex];
  if (rowIndex < 0 || rowIndex >= col.length) return false;

  if (state.activeMode !== 'pickAny' && rowIndex !== 0) {
    return false;
  }

  const box = col[rowIndex];
  const freeSlots = countFreeSlots(state);

  if (box.linkedGroupId) {
    const group = findLinkedGroup(state.columns, box.linkedGroupId);
    if (group.length >= 2) {
      if (state.activeMode !== 'pickAny' && group.some((m) => m.row !== 0)) {
        return false;
      }
      return freeSlots >= group.length;
    }
  }

  return freeSlots >= 1;
}

export function pickBox(
  state: GameState,
  colIndex: number,
  rowIndex: number,
): boolean {
  if (!canPickBox(state, colIndex, rowIndex)) return false;

  const picked = state.columns[colIndex][rowIndex];
  const group = picked.linkedGroupId
    ? findLinkedGroup(state.columns, picked.linkedGroupId)
    : [{ col: colIndex, row: rowIndex, box: picked }];

  const membersToPick =
    group.length > 0 ? group : [{ col: colIndex, row: rowIndex, box: picked }];

  // Remove from columns (highest row index first per column)
  const sortedForSplice = [...membersToPick].sort((a, b) => b.row - a.row);
  for (const m of sortedForSplice) {
    state.columns[m.col].splice(m.row, 1);
  }

  // Ensure contiguous empty dock slots when placing a linked pair/trio
  let startIdx = findContiguousEmptyStart(state.slots, membersToPick.length);
  if (startIdx === -1 && membersToPick.length >= 2) {
    compactDockSlots(state);
    startIdx = findContiguousEmptyStart(state.slots, membersToPick.length);
  }

  const orderedForSlots = [...membersToPick].sort((a, b) => a.col - b.col || a.row - b.row);
  for (let offset = 0; offset < orderedForSlots.length; offset++) {
    const box = orderedForSlots[offset].box;
    const idx =
      startIdx !== -1 ? startIdx + offset : state.slots.findIndex((s) => s === null);
    if (idx === -1) break;
    const slotBox: SlotBox = {
      id: box.id,
      color: box.color,
      remaining: box.count,
      maxCount: box.count,
      linkedGroupId: membersToPick.length >= 2 ? box.linkedGroupId : undefined,
    };
    state.slots[idx] = slotBox;
    state.dispatchCooldowns[idx] = 0;
  }

  if (state.activeMode === 'pickAny') {
    state.activeMode = 'normal';
  }

  refreshSlotBlockedFlags(state);
  return true;
}

export interface TickEvents {
  collected: number;
  iceCracked: number;
  crateBroken: number;
  crateBreaks: { row: number; col: number }[];
  slotCleared: boolean;
  won: boolean;
  jammed: boolean;
}

export function tickGame(
  state: GameState,
  dtSeconds: number,
  speedMultiplier: number,
): TickEvents {
  const events: TickEvents = {
    collected: 0,
    iceCracked: 0,
    crateBroken: 0,
    crateBreaks: [],
    slotCleared: false,
    won: false,
    jammed: false,
  };

  const dt = Math.min(dtSeconds, 0.05) * speedMultiplier;

  // 1. Update particles & popping cells
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vy += 120 * dt;
    p.life += dt;
    if (p.life >= p.maxLife) {
      state.particles.splice(i, 1);
    }
  }

  for (let i = state.poppingCells.length - 1; i >= 0; i--) {
    const pc = state.poppingCells[i];
    pc.life += dt;
    if (pc.life >= pc.maxLife) {
      state.poppingCells.splice(i, 1);
    }
  }

  if (state.status !== 'playing') {
    return events;
  }

  const isCrawler = state.skin === 'ants' || state.skin === 'nanobots';

  const damageNearbyCrates = (row: number, col: number) => {
    for (const crate of state.crates) {
      if (crate.hp > 0 && Math.abs(row - crate.row) + Math.abs(col - crate.col) <= 4) {
        crate.hp--;
        if (crate.hp === 0) {
          events.crateBroken++;
          events.crateBreaks.push({ row: crate.row, col: crate.col });
          spawnPopParticles(state, crate.row, crate.col, 'orange', '#d97706');
        }
      }
    }
  };

  // 2. Update collectors (BFS empty-space crawling or aerial flight)
  for (let i = state.ants.length - 1; i >= 0; i--) {
    const ant = state.ants[i];
    ant.progress += dt / Math.max(0.08, ant.tripDuration);

    if (ant.phase === 'to_target' && ant.progress >= 1) {
      if (state.skin === 'balloons') {
        const key = cellKey(ant.targetRow, ant.targetCol);
        state.reservedKeys.delete(key);
        if (state.grid[ant.targetRow]?.[ant.targetCol] === ant.color) {
          if (state.iceGrid[ant.targetRow]?.[ant.targetCol]) {
            state.iceGrid[ant.targetRow][ant.targetCol] = false;
            events.iceCracked++;
            const slot = state.slots[ant.slotIndex];
            if (slot && slot.remaining > 0) slot.remaining--;
            spawnPopParticles(state, ant.targetRow, ant.targetCol, ant.color, '#bae6fd');
          } else {
            state.grid[ant.targetRow][ant.targetCol] = null;
            state.clearedPixels++;
            events.collected++;
            state.poppingCells.push({
              row: ant.targetRow,
              col: ant.targetCol,
              color: ant.color,
              life: 0,
              maxLife: 0.16,
            });
            const slot = state.slots[ant.slotIndex];
            if (slot && slot.remaining > 0) slot.remaining--;
            spawnPopParticles(state, ant.targetRow, ant.targetCol, ant.color);
            damageNearbyCrates(ant.targetRow, ant.targetCol);
          }
        }
        state.ants.splice(i, 1);
      } else {
        ant.phase = 'collecting';
        ant.progress = 0;
        ant.tripDuration = 0.24;
      }
    } else if (ant.phase === 'collecting' && ant.progress >= 1) {
      const key = cellKey(ant.targetRow, ant.targetCol);
      state.reservedKeys.delete(key);

      if (state.grid[ant.targetRow]?.[ant.targetCol] === ant.color) {
        if (state.iceGrid[ant.targetRow]?.[ant.targetCol]) {
          state.iceGrid[ant.targetRow][ant.targetCol] = false;
          events.iceCracked++;
          const slot = state.slots[ant.slotIndex];
          if (slot && slot.remaining > 0) {
            slot.remaining--;
          }
          spawnPopParticles(state, ant.targetRow, ant.targetCol, ant.color, '#bae6fd');
        } else {
          state.grid[ant.targetRow][ant.targetCol] = null;
          state.clearedPixels++;
          events.collected++;
          if (
            state.conduit &&
            ant.targetRow === state.conduit.row &&
            ant.targetCol === state.conduit.col
          ) {
            state.streamUnlocked = true;
          }
          state.poppingCells.push({
            row: ant.targetRow,
            col: ant.targetCol,
            color: ant.color,
            life: 0,
            maxLife: 0.16,
          });

          const slot = state.slots[ant.slotIndex];
          if (slot && slot.remaining > 0) {
            slot.remaining--;
          }

          spawnPopParticles(state, ant.targetRow, ant.targetCol, ant.color);
          damageNearbyCrates(ant.targetRow, ant.targetCol);
        }
      }

      const holeX =
        ((ant.slotIndex + 0.5) / Math.max(1, state.maxSlots)) * state.cols;
      const holeY = state.rows + 1.85;

      let returnPath: PathPoint[];
      if (isCrawler) {
        const lastWp = ant.path[ant.path.length - 1] ?? {
          x: ant.targetCol + 0.5,
          y: ant.targetRow + 0.5,
        };
        const startR = Math.round(lastWp.y - 0.5);
        const startC = Math.round(lastWp.x - 0.5);
        const goalC = Math.max(0, Math.min(state.cols - 1, Math.round(holeX - 0.5)));
        const crawlBack = findCrawlPath(
          state.grid,
          startR,
          startC,
          state.rows,
          goalC,
          state.exposureMode,
          state.crates,
        );
        returnPath = [...crawlBack, { x: holeX, y: holeY }];
      } else {
        returnPath = [
          { x: ant.targetCol + 0.5, y: ant.targetRow + 0.5 },
          { x: holeX, y: holeY },
        ];
      }

      const len = pathLength(returnPath);
      ant.path = returnPath;
      ant.phase = 'returning';
      ant.progress = 0;
      ant.tripDuration = Math.max(0.72, len * 0.145);
    } else if (ant.phase === 'returning' && ant.progress >= 1) {
      state.ants.splice(i, 1);
    }
  }

  // 3. Clear completed slots (linked pairs must BOTH empty before freeing space)
  const slotReadyToClear = (idx: number): boolean => {
    const s = state.slots[idx];
    if (!s || s.remaining > 0) return false;
    return !state.ants.some((a) => a.slotIndex === idx && a.phase !== 'returning');
  };

  for (let i = 0; i < state.slots.length; i++) {
    const slot = state.slots[i];
    if (!slot) continue;

    if (slot.linkedGroupId) {
      const groupId = slot.linkedGroupId;
      const memberIndices: number[] = [];
      for (let j = 0; j < state.slots.length; j++) {
        if (state.slots[j]?.linkedGroupId === groupId) {
          memberIndices.push(j);
        }
      }
      if (memberIndices.length > 0 && memberIndices.every(slotReadyToClear)) {
        for (const idx of memberIndices) {
          state.slots[idx] = null;
        }
        events.slotCleared = true;
      }
    } else if (slotReadyToClear(i)) {
      state.slots[i] = null;
      events.slotCleared = true;
    }
  }

  // 4. Dispatch new ants from active slots
  const exposed = getExposedCells(
    state.grid,
    state.exposureMode,
    state.crates,
    state.streamGrid,
    state.streamUnlocked ?? true,
  );
  for (let i = 0; i < state.slots.length; i++) {
    state.dispatchCooldowns[i] = Math.max(0, state.dispatchCooldowns[i] - dt);
    const slot = state.slots[i];
    if (!slot || slot.remaining <= 0) continue;

    const pendingOutbound = state.ants.filter(
      (a) => a.slotIndex === i && a.phase !== 'returning',
    ).length;

    if (slot.remaining - pendingOutbound <= 0) continue;
    if (state.dispatchCooldowns[i] > 0) continue;

    // Pick exposed cell of matching color closest to bottom/slot
    let bestIdx = -1;
    let bestScore = -Infinity;
    const slotTargetCol = (i / Math.max(1, state.maxSlots - 1)) * (state.cols - 1);

    for (let e = 0; e < exposed.length; e++) {
      const cell = exposed[e];
      if (cell.color !== slot.color) continue;
      if (state.reservedKeys.has(cellKey(cell.row, cell.col))) continue;

      const score =
        state.skin === 'balloons'
          ? cell.row * 10 - cell.col * 0.01
          : cell.row * 2 - Math.abs(cell.col - slotTargetCol) * 0.5;
      if (score > bestScore) {
        bestScore = score;
        bestIdx = e;
      }
    }

    if (bestIdx !== -1) {
      const target = exposed[bestIdx];
      state.reservedKeys.add(cellKey(target.row, target.col));
      const slotGridX = ((i + 0.5) / Math.max(1, state.maxSlots)) * state.cols;
      const entryCol = Math.max(0, Math.min(state.cols - 1, Math.round(slotGridX - 0.5)));

      let toPath: PathPoint[];
      if (isCrawler) {
        const crawl = findCrawlPath(
          state.grid,
          state.rows,
          entryCol,
          target.row,
          target.col,
          state.exposureMode,
          state.crates,
        );
        toPath = [{ x: slotGridX, y: state.rows + 1.85 }, ...crawl];
      } else {
        toPath = [
          { x: slotGridX, y: state.rows + 1.85 },
          { x: target.col + 0.5, y: target.row + 0.5 },
        ];
      }

      const len = pathLength(toPath);
      const ant: AntAgent = {
        id: uid('ant'),
        color: slot.color,
        slotIndex: i,
        targetRow: target.row,
        targetCol: target.col,
        phase: 'to_target',
        progress: 0,
        tripDuration:
          state.skin === 'balloons'
            ? Math.max(0.32, len * 0.032)
            : Math.max(0.72, len * 0.145),
        path: toPath,
        lateralOffset: ((state.antSpawnSeq++ % 3) - 1) * 0.18,
      };
      state.ants.push(ant);
      state.dispatchCooldowns[i] = isCrawler ? 0.40 : state.skin === 'bees' ? 0.30 : 0.14;
    }
  }

  refreshSlotBlockedFlags(state);

  // 5. Check win
  if (state.clearedPixels >= state.totalPixels && state.ants.length === 0) {
    state.status = 'won';
    events.won = true;
    return events;
  }

  // 6. Check jam
  const allSlotsFull = state.slots.every((s) => s !== null);
  if (allSlotsFull && state.ants.length === 0) {
    const exposedAfter = getExposedCells(
      state.grid,
      state.exposureMode,
      state.crates,
      state.streamGrid,
      state.streamUnlocked ?? true,
    );
    const exposedColors = new Set(exposedAfter.map((c) => c.color));
    const anySlotCanAct = state.slots.some(
      (s) => s !== null && s.remaining > 0 && exposedColors.has(s.color),
    );
    if (!anySlotCanAct) {
      state.status = 'jammed';
      events.jammed = true;
    }
  }

  return events;
}

function spawnPopParticles(
  state: GameState,
  row: number,
  col: number,
  color: ColorId,
  overrideColor?: string,
): void {
  const hex = overrideColor ?? PALETTE[color].fill;
  for (let i = 0; i < 4; i++) {
    const angle = (Math.PI * 2 * i) / 4 + Math.random() * 0.6;
    const speed = 28 + Math.random() * 40;
    const p: PopParticle = {
      x: col + 0.5,
      y: row + 0.5,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 18,
      color: hex,
      size: 2.5 + Math.random() * 2,
      life: 0,
      maxLife: 0.32 + Math.random() * 0.14,
    };
    state.particles.push(p);
  }
}

export function applyExtraSlot(state: GameState): boolean {
  if (state.extraSlotUsed) return false;
  state.extraSlotUsed = true;
  state.maxSlots += 1;
  state.slots.push(null);
  state.dispatchCooldowns.push(0);
  if (state.status === 'jammed') {
    state.status = 'playing';
  }
  refreshSlotBlockedFlags(state);
  return true;
}

export function applyShuffle(state: GameState): boolean {
  const unlinked: QueueBox[] = [];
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
    const { col, row } = positions[i];
    state.columns[col][row] = unlinked[i];
  }

  return true;
}

export function applyClearColor(state: GameState, targetColor: ColorId): boolean {
  let removedAny = false;

  // 1. Clear all matching cells from the grid
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      if (state.grid[r][c] === targetColor) {
        state.grid[r][c] = null;
        state.iceGrid[r][c] = false;
        state.clearedPixels++;
        if (state.conduit && r === state.conduit.row && c === state.conduit.col) {
          state.streamUnlocked = true;
        }
        state.reservedKeys.delete(cellKey(r, c));
        spawnPopParticles(state, r, c, targetColor);
        for (const crate of state.crates) {
          if (crate.hp > 0 && Math.abs(r - crate.row) + Math.abs(c - crate.col) <= 4) {
            crate.hp--;
          }
        }
        removedAny = true;
      }
    }
  }

  // 2. Remove ants targeting that color
  for (let i = state.ants.length - 1; i >= 0; i--) {
    if (state.ants[i].color === targetColor) {
      state.ants.splice(i, 1);
    }
  }

  // 3. Clear matching slots (and unlink/free partners when < 2 members remain)
  for (let i = 0; i < state.slots.length; i++) {
    const s = state.slots[i];
    if (s && s.color === targetColor) {
      const linkId = s.linkedGroupId;
      state.slots[i] = null;
      if (linkId) {
        const remainingMembers = state.slots.filter((p) => p?.linkedGroupId === linkId);
        if (remainingMembers.length < 2) {
          for (let j = 0; j < state.slots.length; j++) {
            const partner = state.slots[j];
            if (partner && partner.linkedGroupId === linkId) {
              partner.linkedGroupId = undefined;
              if (partner.remaining <= 0) {
                state.slots[j] = null;
              }
            }
          }
        }
      }
      removedAny = true;
    }
  }

  // 4. Remove matching boxes from the queue (unlink remaining member if < 2 remain)
  for (let c = 0; c < 4; c++) {
    for (let r = state.columns[c].length - 1; r >= 0; r--) {
      const box = state.columns[c][r];
      if (box.color === targetColor) {
        const linkId = box.linkedGroupId;
        state.columns[c].splice(r, 1);
        if (linkId) {
          const rest = findLinkedGroup(state.columns, linkId);
          if (rest.length < 2) {
            for (const m of rest) m.box.linkedGroupId = undefined;
          }
        }
        removedAny = true;
      }
    }
  }

  state.activeMode = 'normal';

  if (state.clearedPixels >= state.totalPixels) {
    state.ants = [];
    state.status = 'won';
  } else if (state.status === 'jammed') {
    state.status = 'playing';
  }

  refreshSlotBlockedFlags(state);
  return removedAny;
}
