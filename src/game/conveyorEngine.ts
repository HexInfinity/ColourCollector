import { PALETTE_LIST } from './palette';
import type { ColorId, DifficultyTier, GameStatus, SlotBox } from './types';

export interface BeltBlock {
  id: string;
  color: ColorId;
  /** Position along the oval conveyor loop [0 .. 1) */
  pos: number;
  lateral: number;
}

export interface SortingTruck {
  index: number;
  targetColor: ColorId;
  blocks: ColorId[];
  capacity: number;
  /** 0 when parked; >0..1 while driving away into the underpass exit tunnel */
  departProgress: number;
}

export interface FlyingBeltBlock {
  id: string;
  color: ColorId;
  fromPos: number;
  fromLateral: number;
  fromDock?: boolean;
  toTruckIdx: number;
  progress: number;
}

export interface ConveyorGameState {
  difficulty: DifficultyTier;
  levelNumber: number;
  trucksCleared: number;
  trucksGoal: number;
  trucks: SortingTruck[];
  truckQueue: ColorId[];
  beltItems: BeltBlock[];
  flyingBlocks: FlyingBeltBlock[];
  slots: (SlotBox | null)[];
  maxSlots: number;
  extraSlotUsed: boolean;
  activeColors: ColorId[];
  status: GameStatus;
}

let cUid = 1;
function uid(prefix: string): string {
  return `${prefix}_${cUid++}`;
}

function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Position window along the right-hand straightaway & entry curve beside the loading bays */
export function isInLoadingZone(pos: number): boolean {
  const p = ((pos % 1) + 1) % 1;
  return p <= 0.56 || p >= 0.9;
}

export function refreshConveyorDockFlags(state: ConveyorGameState): void {
  const openNeed = new Set<ColorId>();
  for (const t of state.trucks) {
    if (t.departProgress > 0) continue;
    const req = t.blocks[0] ?? t.targetColor;
    const incoming = state.flyingBlocks.filter((f) => f.toTruckIdx === t.index).length;
    if (t.blocks.length + incoming < t.capacity) {
      openNeed.add(req);
    }
  }

  for (const s of state.slots) {
    if (!s) continue;
    s.isBlocked = s.remaining > 0 && !openNeed.has(s.color);
  }
}

export function createConveyorLevel(
  levelNumber: number,
  difficulty: DifficultyTier = 'standard',
): ConveyorGameState {
  const safeLvl = Math.max(1, Math.floor(levelNumber));
  const rand = mulberry32(safeLvl * 48271 + 911);

  const numColors = Math.min(
    6,
    (difficulty === 'master' ? 5 : 4) + Math.floor((safeLvl - 1) / 3),
  );
  const activeColors = [...PALETTE_LIST]
    .filter((p) => p.id !== 'white' && p.id !== 'dark' && p.id !== 'peach')
    .sort(() => rand() - 0.5)
    .slice(0, numColors)
    .map((p) => p.id);

  const trucksGoal = 6 + Math.min(6, safeLvl - 1);
  const truckSlots = 4;

  const trucks: SortingTruck[] = Array.from({ length: truckSlots }, (_, idx) => {
    const color = activeColors[idx % activeColors.length];
    const seedCount = idx === 1 ? 2 : idx < 3 ? 1 : 0;
    return {
      index: idx,
      targetColor: color,
      blocks: Array.from({ length: seedCount }, () => color),
      capacity: 4,
      departProgress: 0,
    };
  });

  const truckQueue: ColorId[] = [];
  for (let i = truckSlots; i < trucksGoal; i++) {
    truckQueue.push(activeColors[Math.floor(rand() * activeColors.length)]);
  }

  // Populate dense 88-cube oval belt river in cohesive colour clusters (3–5 blocks each)
  const beltCount = 88;
  const beltItems: BeltBlock[] = [];
  let cursor = 0;
  while (cursor < beltCount) {
    const color = activeColors[Math.floor(rand() * activeColors.length)];
    const runLen = Math.min(beltCount - cursor, 3 + Math.floor(rand() * 3));
    for (let k = 0; k < runLen; k++) {
      const idx = cursor + k;
      const laneOffset = idx % 2 === 0 ? -7 : 7;
      beltItems.push({
        id: uid('bb'),
        color,
        pos: idx / beltCount,
        lateral: laneOffset + (rand() - 0.5) * 4,
      });
    }
    cursor += runLen;
  }

  const maxSlots = difficulty === 'relaxed' ? 6 : difficulty === 'master' ? 4 : 5;

  const state: ConveyorGameState = {
    difficulty,
    levelNumber: safeLvl,
    trucksCleared: 0,
    trucksGoal,
    trucks,
    truckQueue,
    beltItems,
    flyingBlocks: [],
    slots: Array.from({ length: maxSlots }, () => null),
    maxSlots,
    extraSlotUsed: false,
    activeColors,
    status: 'playing',
  };

  refreshConveyorDockFlags(state);
  return state;
}

/** Computes oval conveyor track (x, y) inside the canvas dimensions. */
export function getOvalPoint(
  pos: number,
  cx: number,
  cy: number,
  rx: number,
  ry: number,
): { x: number; y: number } {
  const angle = pos * Math.PI * 2 - Math.PI / 2;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: cx + Math.sign(cos) * Math.pow(Math.abs(cos), 0.72) * rx,
    y: cy + Math.sign(sin) * Math.pow(Math.abs(sin), 0.78) * ry,
  };
}

function replenishBeltCluster(state: ConveyorGameState, targetCount = 88): void {
  while (state.beltItems.length < targetCount) {
    const neededColors = state.trucks
      .filter((t) => t.departProgress === 0)
      .map((t) => t.blocks[0] ?? t.targetColor);
    const pool =
      neededColors.length > 0 && Math.random() < 0.72 ? neededColors : state.activeColors;
    const color = pool[Math.floor(Math.random() * pool.length)];
    // Spawn on left/back entry side so incoming cubes visibly travel around to the loading zone
    const basePos = 0.62 + Math.random() * 0.24;
    const run = Math.min(3, targetCount - state.beltItems.length);
    for (let k = 0; k < run; k++) {
      state.beltItems.push({
        id: uid('bb'),
        color,
        pos: (basePos + k * 0.012) % 1,
        lateral: ((k % 2 === 0 ? -7 : 7) + (Math.random() - 0.5) * 4),
      });
    }
  }
}

/**
 * Tapping a parked truck loads matching blocks from the Overflow Holding Dock first
 * and then from the Right-Side Magnetic Loading Zone of the belt.
 */
export function tapSortingTruck(state: ConveyorGameState, truckIdx: number): number {
  if (state.status !== 'playing') return 0;
  const truck = state.trucks[truckIdx];
  if (!truck || truck.departProgress > 0) return 0;

  const incomingForTruck = state.flyingBlocks.filter((f) => f.toTruckIdx === truckIdx).length;
  let spaceLeft = truck.capacity - truck.blocks.length - incomingForTruck;
  if (spaceLeft <= 0) return 0;

  const targetColor: ColorId =
    truck.blocks[0] ??
    state.flyingBlocks.find((f) => f.toTruckIdx === truckIdx)?.color ??
    truck.targetColor;

  let pulled = 0;

  // 1. Drain any matching overflow stacks from Holding Dock first
  for (let s = 0; s < state.slots.length && spaceLeft > 0; s++) {
    const slot = state.slots[s];
    if (!slot || slot.color !== targetColor || slot.remaining <= 0) continue;
    const take = Math.min(spaceLeft, slot.remaining);
    for (let k = 0; k < take; k++) {
      state.flyingBlocks.push({
        id: uid('df'),
        color: targetColor,
        fromPos: 0.45,
        fromLateral: 0,
        fromDock: true,
        toTruckIdx: truckIdx,
        progress: 0,
      });
      pulled++;
      spaceLeft--;
    }
    slot.remaining -= take;
    if (slot.remaining <= 0) {
      state.slots[s] = null;
    }
  }

  // 2. Pull matching cubes from the Right-Side Loading Zone on the conveyor belt
  for (let i = state.beltItems.length - 1; i >= 0 && spaceLeft > 0; i--) {
    const item = state.beltItems[i];
    if (item.color === targetColor && isInLoadingZone(item.pos)) {
      state.beltItems.splice(i, 1);
      state.flyingBlocks.push({
        id: item.id,
        color: item.color,
        fromPos: item.pos,
        fromLateral: item.lateral,
        toTruckIdx: truckIdx,
        progress: 0,
      });
      pulled++;
      spaceLeft--;
    }
  }

  replenishBeltCluster(state);
  refreshConveyorDockFlags(state);
  return pulled;
}

/**
 * Grabs a matching colour cluster near `beltIdx` on the conveyor: matching trucks load directly,
 * while excess/unmatched blocks spill into the Overflow Holding Dock (jamming if all sockets fill).
 */
export function tapBeltCluster(
  state: ConveyorGameState,
  beltIdx: number,
): { toTrucks: number; toDock: number; jammed: boolean } {
  const result = { toTrucks: 0, toDock: 0, jammed: false };
  if (state.status !== 'playing') return result;
  const anchor = state.beltItems[beltIdx];
  if (!anchor) return result;

  const color = anchor.color;
  const anchorPos = anchor.pos;
  const pickedIndices: number[] = [];

  for (let i = 0; i < state.beltItems.length && pickedIndices.length < 4; i++) {
    const it = state.beltItems[i];
    if (it.color !== color) continue;
    const rawDiff = Math.abs(it.pos - anchorPos);
    const cycDist = Math.min(rawDiff, 1 - rawDiff);
    if (cycDist <= 0.08) {
      pickedIndices.push(i);
    }
  }

  pickedIndices.sort((a, b) => b - a);
  const removed: BeltBlock[] = [];
  for (const idx of pickedIndices) {
    removed.push(state.beltItems.splice(idx, 1)[0]);
  }

  for (const item of removed) {
    // Prefer an active parked truck whose manifest expects `color`
    let targetTruckIdx = -1;
    for (const truck of state.trucks) {
      if (truck.departProgress > 0) continue;
      const req =
        truck.blocks[0] ??
        state.flyingBlocks.find((f) => f.toTruckIdx === truck.index)?.color ??
        truck.targetColor;
      const incoming = state.flyingBlocks.filter((f) => f.toTruckIdx === truck.index).length;
      if (req === color && truck.blocks.length + incoming < truck.capacity) {
        targetTruckIdx = truck.index;
        break;
      }
    }

    if (targetTruckIdx !== -1) {
      state.flyingBlocks.push({
        id: item.id,
        color,
        fromPos: item.pos,
        fromLateral: item.lateral,
        toTruckIdx: targetTruckIdx,
        progress: 0,
      });
      result.toTrucks++;
    } else {
      // Spill into existing dock stack (< 4) or an empty recessed socket
      const stackIdx = state.slots.findIndex(
        (s) => s !== null && s.color === color && s.remaining < 4,
      );
      if (stackIdx !== -1) {
        state.slots[stackIdx]!.remaining++;
        result.toDock++;
      } else {
        const emptyIdx = state.slots.findIndex((s) => s === null);
        if (emptyIdx !== -1) {
          state.slots[emptyIdx] = {
            id: uid('cs'),
            color,
            remaining: 1,
            maxCount: 4,
          };
          result.toDock++;
        } else {
          // Overflow holding dock jammed!
          state.status = 'jammed';
          result.jammed = true;
          break;
        }
      }
    }
  }

  replenishBeltCluster(state);
  refreshConveyorDockFlags(state);
  return result;
}

/** Dispatches held overflow cubes from a Holding Dock socket onto a matching parked truck. */
export function dispatchDockSlotToTruck(
  state: ConveyorGameState,
  slotIdx: number,
): number {
  if (state.status !== 'playing') return 0;
  const slot = state.slots[slotIdx];
  if (!slot || slot.remaining <= 0) return 0;

  let dispatched = 0;
  for (const truck of state.trucks) {
    if (truck.departProgress > 0 || slot.remaining <= 0) continue;
    const req =
      truck.blocks[0] ??
      state.flyingBlocks.find((f) => f.toTruckIdx === truck.index)?.color ??
      truck.targetColor;
    const incoming = state.flyingBlocks.filter((f) => f.toTruckIdx === truck.index).length;
    const spaceLeft = truck.capacity - truck.blocks.length - incoming;
    if (req === slot.color && spaceLeft > 0) {
      const take = Math.min(spaceLeft, slot.remaining);
      for (let k = 0; k < take; k++) {
        state.flyingBlocks.push({
          id: uid('df'),
          color: slot.color,
          fromPos: 0.45,
          fromLateral: 0,
          fromDock: true,
          toTruckIdx: truck.index,
          progress: 0,
        });
        dispatched++;
      }
      slot.remaining -= take;
    }
  }

  if (slot.remaining <= 0) {
    state.slots[slotIdx] = null;
  }
  refreshConveyorDockFlags(state);
  return dispatched;
}

export function clearSortingTruck(state: ConveyorGameState, truckIdx: number): boolean {
  const truck = state.trucks[truckIdx];
  if (!truck || truck.blocks.length === 0 || truck.departProgress > 0) return false;
  truck.blocks = [];
  state.flyingBlocks = state.flyingBlocks.filter((f) => f.toTruckIdx !== truckIdx);
  if (state.status === 'jammed') {
    state.status = 'playing';
  }
  refreshConveyorDockFlags(state);
  return true;
}

export function applyConveyorExtraSlot(state: ConveyorGameState): boolean {
  if (state.extraSlotUsed) return false;
  state.extraSlotUsed = true;
  state.maxSlots++;
  state.slots.push(null);
  if (state.status === 'jammed') {
    state.status = 'playing';
  }
  refreshConveyorDockFlags(state);
  return true;
}

export function clearConveyorColor(state: ConveyorGameState, color: ColorId): boolean {
  let changed = false;
  for (let i = 0; i < state.slots.length; i++) {
    if (state.slots[i]?.color === color) {
      state.slots[i] = null;
      changed = true;
    }
  }
  for (const t of state.trucks) {
    if (t.departProgress > 0) continue;
    const req = t.blocks[0] ?? t.targetColor;
    if (req === color) {
      const missing = t.capacity - t.blocks.length;
      for (let k = 0; k < missing; k++) t.blocks.push(color);
      t.departProgress = 0.01;
      state.trucksCleared++;
      changed = true;
    }
  }
  if (state.trucksCleared >= state.trucksGoal) {
    state.status = 'won';
  } else if (state.status === 'jammed') {
    state.status = 'playing';
  }
  refreshConveyorDockFlags(state);
  return changed;
}

export function shuffleBeltColors(state: ConveyorGameState): boolean {
  if (state.beltItems.length < 2) return false;
  state.beltItems.sort((a, b) => a.color.localeCompare(b.color));
  const total = state.beltItems.length;
  for (let i = 0; i < total; i++) {
    state.beltItems[i].pos = i / total;
  }
  return true;
}

export function tickConveyorGame(
  state: ConveyorGameState,
  dtSeconds: number,
  speedMultiplier: number,
): { loaded: number; truckDone: boolean; won: boolean } {
  const events = { loaded: 0, truckDone: false, won: false };
  const dt = Math.min(dtSeconds, 0.05) * speedMultiplier;

  if (state.status !== 'playing') return events;

  const beltSpeed =
    state.difficulty === 'relaxed'
      ? 0.042
      : state.difficulty === 'master'
        ? 0.068
        : 0.055;
  for (const item of state.beltItems) {
    item.pos = (item.pos + dt * beltSpeed) % 1;
  }

  for (let i = state.flyingBlocks.length - 1; i >= 0; i--) {
    const fb = state.flyingBlocks[i];
    fb.progress += dt * 3.8;
    if (fb.progress >= 1) {
      const truck = state.trucks[fb.toTruckIdx];
      if (truck && truck.blocks.length < truck.capacity && truck.departProgress === 0) {
        truck.blocks.push(fb.color);
        events.loaded++;
        if (truck.blocks.length >= truck.capacity) {
          truck.departProgress = 0.01;
          state.trucksCleared++;
          events.truckDone = true;
          if (state.trucksCleared >= state.trucksGoal) {
            state.status = 'won';
            events.won = true;
          }
        }
      }
      state.flyingBlocks.splice(i, 1);
    }
  }

  // Departing trucks drive leftward cleanly into the underpass exit tunnel & next truck rolls in
  for (const truck of state.trucks) {
    if (truck.departProgress > 0) {
      truck.departProgress += dt * 1.9;
      if (truck.departProgress >= 1) {
        truck.departProgress = 0;
        truck.blocks = [];
        const heldDockColors = state.slots
          .filter((s): s is SlotBox => s !== null && s.remaining > 0)
          .map((s) => s.color);
        const nextColor =
          state.truckQueue.shift() ??
          heldDockColors[0] ??
          state.activeColors[truck.index % state.activeColors.length];
        truck.targetColor = nextColor;
      }
    }
  }

  refreshConveyorDockFlags(state);
  return events;
}
