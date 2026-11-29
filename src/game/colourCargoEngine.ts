import type { AssistType, ColorId, DifficultyTier, GameStatus } from './types';

export const FRAGS_PER_BLOCK = 20;
export const BAYS_PER_TRUCK = 4;

export type CargoLoopShape = 'stadium' | 'wide-oval' | 'capsule';

export interface CargoBay {
  color: ColorId | null;
  packed: boolean;
  incomingCount: number;
  packedCount: number;
  incomingColor?: ColorId | null;
}

export interface CargoTruck {
  id: number;
  target: ColorId;
  z: number;
  beltU: number;
  bays: CargoBay[];
}

export interface CargoPourFrag {
  id: number;
  color: ColorId;
  srcId: number;
  fromX: number;
  fromY: number;
  fromZ: number;
  targetBeltU: number;
  lane: number;
  age: number;
  duration: number;
}

export interface CargoBeltFrag {
  id: number;
  color: ColorId;
  srcId: number;
  beltAge: number;
  u: number;
  lane: number;
  state: 'belt' | 'loading';
  targetTruckId?: number;
  targetBayIdx?: number;
  startX?: number;
  startY?: number;
  startZ?: number;
  age: number;
}

export interface ColourCargoState {
  levelNumber: number;
  difficulty: DifficultyTier;
  loopShape: CargoLoopShape;
  trucks: CargoTruck[];
  pourStreams: CargoPourFrag[];
  beltFragments: CargoBeltFrag[];
  maxBeltFragments: number;
  nextFragId: number;
  slatOffset: number;
  stuckTimer: number;
  status: GameStatus;
  activeMode: 'normal' | AssistType;
  extraSlotUsed: boolean;
  clearedBlocks: number;
  totalBlocks: number;
}

const CARGO_PALETTE_ORDER: ColorId[] = ['green', 'purple', 'red', 'cyan', 'yellow'];

export function getLoopShapeForLevel(levelNumber: number): CargoLoopShape {
  const shapes: CargoLoopShape[] = ['stadium', 'wide-oval', 'capsule'];
  return shapes[(Math.max(1, levelNumber) - 1) % shapes.length];
}

export function sampleCargoBeltPoint(
  u: number,
  laneOffset: number,
  shape: CargoLoopShape,
): { x: number; y: number; z: number } {
  const hw = (shape === 'wide-oval' ? 2.72 : 2.54) + laneOffset;
  const hh = (shape === 'capsule' ? 3.74 : 3.54) + laneOffset;
  const cr = shape === 'capsule' ? 1.45 : shape === 'wide-oval' ? 1.25 : 1.05;
  const t = ((u % 1) + 1) % 1;
  const side = Math.floor(t * 4);
  const f = t * 4 - side;
  let x = 0;
  let z = 0;
  if (side === 0) {
    x = -hw + f * hw * 2;
    z = -hh;
  } else if (side === 1) {
    x = hw;
    z = -hh + f * hh * 2;
  } else if (side === 2) {
    x = hw - f * hw * 2;
    z = hh;
  } else {
    x = -hw;
    z = hh - f * hh * 2;
  }

  const cx = hw - cr;
  const cz = hh - cr;
  if (Math.abs(x) > cx && Math.abs(z) > cz) {
    const sx = Math.sign(x);
    const sz = Math.sign(z);
    const ang = Math.atan2(Math.abs(z) - cz, Math.abs(x) - cx);
    x = sx * (cx + Math.cos(ang) * cr);
    z = sz * (cz + Math.sin(ang) * cr);
  }
  return { x, y: 0.26, z };
}

/** Deterministic BFS solvability verifier under the cab-base + color-match merge rules. */
export function solveCargoState(
  startBays: Array<Array<ColorId | null>>,
  targets: ColorId[],
  maxBeltBlocks: number,
  startBelt: Partial<Record<ColorId, number>> = {},
): number[] {
  function settle(
    bays: Array<Array<ColorId | null>>,
    belt: Partial<Record<ColorId, number>>,
  ) {
    let changed = true;
    const nextBays = bays.map((b) => b.slice());
    const nextBelt: Partial<Record<ColorId, number>> = { ...belt };
    while (changed) {
      changed = false;
      for (let ti = 0; ti < nextBays.length; ti++) {
        const row = nextBays[ti];
        const tgt = targets[ti];
        let ex = -1;
        for (let k = BAYS_PER_TRUCK - 1; k >= 0; k--) {
          if (row[k] !== null) {
            ex = k;
            break;
          }
        }
        if (ex === -1) {
          if ((nextBelt[tgt] || 0) > 0) {
            row[0] = tgt;
            nextBelt[tgt] = (nextBelt[tgt] || 0) - 1;
            changed = true;
          }
        } else if (ex < BAYS_PER_TRUCK - 1) {
          const c = row[ex]!;
          if ((nextBelt[c] || 0) > 0) {
            row[ex + 1] = c;
            nextBelt[c] = (nextBelt[c] || 0) - 1;
            changed = true;
          }
        }
      }
    }
    return { bays: nextBays, belt: nextBelt };
  }

  const isTruckSorted = (row: Array<ColorId | null>, ti: number) =>
    row.every((c) => c === targets[ti]);
  const isSolved = (bays: Array<Array<ColorId | null>>) =>
    bays.every((row, ti) => isTruckSorted(row, ti));
  const beltCount = (belt: Partial<Record<ColorId, number>>) =>
    Object.values(belt).reduce<number>((a, b) => a + (b ?? 0), 0);

  const init = settle(startBays, startBelt);
  const visited = new Set<string>([JSON.stringify(init)]);
  const queue: Array<{ state: typeof init; path: number[] }> = [{ state: init, path: [] }];

  while (queue.length > 0 && visited.size < 18000) {
    const { state, path } = queue.shift()!;
    if (isSolved(state.bays)) return path;

    for (let ti = 0; ti < state.bays.length; ti++) {
      const row = state.bays[ti];
      if (isTruckSorted(row, ti)) continue;
      let ex = -1;
      for (let k = BAYS_PER_TRUCK - 1; k >= 0; k--) {
        if (row[k] !== null) {
          ex = k;
          break;
        }
      }
      if (ex < 0) continue;
      const pouredColor = row[ex]!;
      let start = ex;
      while (start > 0 && row[start - 1] === pouredColor) start--;
      const span = ex - start + 1;
      const room = maxBeltBlocks - beltCount(state.belt);
      if (room < 1) continue;
      const slices = Math.min(span, room);
      const pourStart = ex - slices + 1;

      const nb = state.bays.map((r) => r.slice());
      for (let k = pourStart; k <= ex; k++) nb[ti][k] = null;
      const nBelt = {
        ...state.belt,
        [pouredColor]: (state.belt[pouredColor] || 0) + slices,
      };
      const settled = settle(nb, nBelt);
      const key = JSON.stringify(settled);
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ state: settled, path: [...path, ti] });
      }
    }
  }
  return [];
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createColourCargoLevel(
  levelNumber: number,
  difficulty: DifficultyTier = 'standard',
): ColourCargoState {
  const truckCount =
    levelNumber <= 1 && difficulty === 'relaxed'
      ? 3
      : levelNumber >= 6 && difficulty !== 'relaxed'
        ? 5
        : 4;
  const targets = CARGO_PALETTE_ORDER.slice(0, truckCount);
  const maxBeltBlocks = difficulty === 'relaxed' ? 6 : 5;
  const maxBeltFragments = maxBeltBlocks * FRAGS_PER_BLOCK;
  const loopShape = getLoopShapeForLevel(levelNumber);

  // Known verified fallback for 4 trucks
  let chosenBays: ColorId[][] = [
    ['green', 'cyan', 'red', 'purple'],
    ['purple', 'green', 'cyan', 'green'],
    ['purple', 'green', 'red', 'purple'],
    ['red', 'red', 'cyan', 'cyan'],
  ];

  if (truckCount !== 4 || levelNumber !== 2) {
    const rng = seededRand(levelNumber * 7919 + (difficulty === 'master' ? 313 : difficulty === 'relaxed' ? 17 : 97));
    const pool: ColorId[] = [];
    for (const c of targets) {
      for (let k = 0; k < BAYS_PER_TRUCK; k++) pool.push(c);
    }

    let found = false;
    for (let attempt = 0; attempt < 250; attempt++) {
      const arr = pool.slice();
      for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        [arr[i], arr[j]] = [arr[j], arr[i]];
      }
      const candidate: ColorId[][] = [];
      for (let t = 0; t < truckCount; t++) {
        candidate.push(arr.slice(t * BAYS_PER_TRUCK, (t + 1) * BAYS_PER_TRUCK));
      }
      // Avoid already-solved trucks
      if (candidate.some((b, i) => b.every((c) => c === targets[i]))) continue;
      const path = solveCargoState(candidate, targets, maxBeltBlocks);
      if (path.length >= truckCount * 2) {
        chosenBays = candidate;
        found = true;
        break;
      }
    }

    if (!found) {
      // Deterministic cyclic shift fallback (always solvable within 5 belt blocks)
      chosenBays = targets.map((_, ti) => [
        targets[ti],
        targets[(ti + 1) % truckCount],
        targets[(ti + 2) % truckCount],
        targets[(ti + 1) % truckCount],
      ]);
      // Ensure exact colour counts by rotating cleanly
      const exact: ColorId[][] = targets.map((_, ti) => [
        targets[(ti + 1) % truckCount],
        targets[(ti + 2) % truckCount],
        targets[(ti + 3) % truckCount],
        targets[ti],
      ]);
      chosenBays = exact;
    }
  }

  const zSpan = truckCount === 3 ? 2.9 : truckCount === 5 ? 4.8 : 4.11;
  const trucks: CargoTruck[] = targets.map((tgt, idx) => {
    const frac = idx / (truckCount - 1);
    const z = -zSpan / 2 + frac * zSpan;
    const beltU = 0.29 + frac * 0.17;
    return {
      id: idx,
      target: tgt,
      z,
      beltU,
      bays: chosenBays[idx].map((col) => ({
        color: col,
        packed: false,
        incomingCount: 0,
        packedCount: 0,
        incomingColor: null,
      })),
    };
  });

  const state: ColourCargoState = {
    levelNumber,
    difficulty,
    loopShape,
    trucks,
    pourStreams: [],
    beltFragments: [],
    maxBeltFragments,
    nextFragId: 1,
    slatOffset: 0,
    stuckTimer: 0,
    status: 'playing',
    activeMode: 'normal',
    extraSlotUsed: false,
    clearedBlocks: 0,
    totalBlocks: truckCount * BAYS_PER_TRUCK,
  };
  syncTruckPackedFlags(state);
  return state;
}

export function getExposedCargoBayIndex(truck: CargoTruck): number {
  for (let i = BAYS_PER_TRUCK - 1; i >= 0; i--) {
    if (truck.bays[i].color !== null) return i;
  }
  return -1;
}

export function isCargoTruckSorted(truck: CargoTruck): boolean {
  return truck.bays.every((b) => b.color === truck.target);
}

export function syncTruckPackedFlags(state: ColourCargoState): void {
  let sortedSlices = 0;
  for (const tr of state.trucks) {
    const sorted = isCargoTruckSorted(tr);
    for (const b of tr.bays) {
      b.packed = sorted;
      if (sorted) sortedSlices++;
    }
  }
  state.clearedBlocks = sortedSlices;
}

export function countUnclaimedBeltBeads(state: ColourCargoState, color: ColorId): number {
  let available = 0;
  for (const p of state.pourStreams) {
    if (p.color === color) available++;
  }
  for (const f of state.beltFragments) {
    if (f.state === 'belt' && f.color === color) available++;
  }
  let reserved = 0;
  for (const tr of state.trucks) {
    for (const b of tr.bays) {
      if (
        b.color === null &&
        b.incomingCount > 0 &&
        b.incomingCount < FRAGS_PER_BLOCK &&
        b.incomingColor === color
      ) {
        reserved += FRAGS_PER_BLOCK - b.incomingCount;
      }
    }
  }
  return available - reserved;
}

export function findAcceptingCargoBay(
  truck: CargoTruck,
  color: ColorId,
  state?: ColourCargoState,
): number {
  const ex = getExposedCargoBayIndex(truck);
  const nextOpen = ex + 1;
  if (nextOpen >= BAYS_PER_TRUCK) return -1;
  if (ex === -1) {
    if (color !== truck.target) return -1;
  } else if (truck.bays[ex].color !== color) {
    return -1;
  }
  const b = truck.bays[nextOpen];
  if (b.color === null && b.incomingCount < FRAGS_PER_BLOCK) {
    if (b.incomingCount > 0) {
      return b.incomingColor === color ? nextOpen : -1;
    }
    if (state && countUnclaimedBeltBeads(state, color) < FRAGS_PER_BLOCK) {
      return -1;
    }
    return nextOpen;
  }
  return -1;
}

export function getTruckBayWorldCenter(truck: CargoTruck, bayIdx: number): { x: number; y: number; z: number } {
  const bayOffsets = [-0.54, 0.02, 0.58, 1.14];
  const scale = truck.z > 2.1 || truck.z < -2.1 ? 0.72 : 0.80;
  const baseX = -0.08;
  return {
    x: baseX + bayOffsets[bayIdx] * scale,
    y: 0.27 + 0.54 * scale,
    z: truck.z,
  };
}

export function pourExposedCargoBlock(state: ColourCargoState, truckIdx: number): boolean {
  if (state.status !== 'playing') return false;
  const truck = state.trucks[truckIdx];
  if (!truck || isCargoTruckSorted(truck)) return false;
  if (truck.bays.some((b) => b.incomingCount > 0 || b.packedCount > 0)) return false;

  const ex = getExposedCargoBayIndex(truck);
  if (ex < 0) return false;

  const blockColor = truck.bays[ex].color!;
  let start = ex;
  while (start > 0 && truck.bays[start - 1].color === blockColor) start--;
  const span = ex - start + 1;

  const roomLeft = state.maxBeltFragments - (state.beltFragments.length + state.pourStreams.length);
  const maxSlicesCanFit = Math.floor(roomLeft / FRAGS_PER_BLOCK);
  if (maxSlicesCanFit < 1) return false;

  const slicesToPour = Math.min(span, maxSlicesCanFit);
  const pourStartIdx = ex - slicesToPour + 1;
  const totalFrags = slicesToPour * FRAGS_PER_BLOCK;

  for (let k = pourStartIdx; k <= ex; k++) {
    truck.bays[k].color = null;
  }
  syncTruckPackedFlags(state);

  const p0 = getTruckBayWorldCenter(truck, pourStartIdx);
  const p1 = getTruckBayWorldCenter(truck, ex);
  const cx = (p0.x + p1.x) * 0.5;
  const cy = p0.y;
  const cz = p0.z;
  const lanes = [-0.24, -0.08, 0.08, 0.24];

  for (let i = 0; i < totalFrags; i++) {
    const lane = lanes[i % 4] + (Math.random() - 0.5) * 0.04;
    const uOff = (((truck.beltU - 0.03 - i * 0.0085) % 1) + 1) % 1;
    state.pourStreams.push({
      id: state.nextFragId++,
      color: blockColor,
      srcId: truck.id,
      fromX: cx,
      fromY: cy,
      fromZ: cz,
      targetBeltU: uOff,
      lane,
      age: -i * 0.016,
      duration: 0.28,
    });
  }
  return true;
}

export function tickColourCargo(
  state: ColourCargoState,
  dtSec: number,
  speedMultiplier = 1,
): { merged: number; completed: boolean; lost: boolean } {
  if (state.status !== 'playing') {
    return { merged: 0, completed: false, lost: false };
  }
  const dt = Math.min(0.05, dtSec) * speedMultiplier;
  let merged = 0;

  state.slatOffset = (state.slatOffset + dt * 0.13) % 1;

  // 1. Advance pour streams onto the belt
  for (let i = state.pourStreams.length - 1; i >= 0; i--) {
    const p = state.pourStreams[i];
    p.age += dt;
    if (p.age >= p.duration) {
      state.beltFragments.push({
        id: p.id,
        color: p.color,
        srcId: p.srcId,
        beltAge: 0,
        u: p.targetBeltU,
        lane: p.lane,
        state: 'belt',
        age: 0,
      });
      state.pourStreams.splice(i, 1);
    }
  }

  // 2. Move belt fragments clockwise at half speed (0.13 laps/sec)
  for (const f of state.beltFragments) {
    if (f.state === 'belt') {
      f.u = (f.u + dt * 0.13) % 1;
      f.beltAge += dt;
    }
  }

  // 3. Invisible sphere-of-influence repulsion
  const SPHERE_RADIUS = 0.25;
  for (let i = 0; i < state.beltFragments.length; i++) {
    const a = state.beltFragments[i];
    if (a.state !== 'belt') continue;
    const pa = sampleCargoBeltPoint(a.u, a.lane, state.loopShape);
    for (let j = i + 1; j < state.beltFragments.length; j++) {
      const b = state.beltFragments[j];
      if (b.state !== 'belt') continue;
      const pb = sampleCargoBeltPoint(b.u, b.lane, state.loopShape);
      const dx = pa.x - pb.x;
      const dz = pa.z - pb.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < SPHERE_RADIUS * SPHERE_RADIUS) {
        const du = ((a.u - b.u + 1.5) % 1) - 0.5;
        const pushU = 0.0045 * (1 - Math.sqrt(distSq) / SPHERE_RADIUS);
        if (du >= 0) {
          b.u = (((b.u - pushU) % 1) + 1) % 1;
        } else {
          a.u = (((a.u - pushU) % 1) + 1) % 1;
        }
        const dl = a.lane - b.lane;
        const laneNudge = (dl >= 0 ? 1 : -1) * 0.18 * dt;
        a.lane = Math.max(-0.27, Math.min(0.27, a.lane + laneNudge));
        b.lane = Math.max(-0.27, Math.min(0.27, b.lane - laneNudge));
      }
    }
  }

  // 4. Check truck pull-ins & advance loading beads
  for (let i = state.beltFragments.length - 1; i >= 0; i--) {
    const f = state.beltFragments[i];
    if (f.state === 'belt') {
      for (const tr of state.trucks) {
        if (tr.id === f.srcId && f.beltAge < 0.7) continue;
        const dist = Math.abs(((f.u - tr.beltU + 1.5) % 1) - 0.5);
        if (dist < 0.028) {
          const bayIdx = findAcceptingCargoBay(tr, f.color, state);
          if (bayIdx >= 0) {
            const pos = sampleCargoBeltPoint(f.u, f.lane, state.loopShape);
            f.state = 'loading';
            f.targetTruckId = tr.id;
            f.targetBayIdx = bayIdx;
            f.startX = pos.x;
            f.startY = pos.y;
            f.startZ = pos.z;
            f.age = 0;
            tr.bays[bayIdx].incomingColor = f.color;
            tr.bays[bayIdx].incomingCount += 1;
            break;
          }
        }
      }
    } else {
      f.age += dt;
      if (f.age >= 0.26) {
        const tr = state.trucks[f.targetTruckId!];
        const bay = tr?.bays[f.targetBayIdx!];
        if (tr && bay && !bay.packed) {
          bay.packedCount += 1;
          if (bay.packedCount >= FRAGS_PER_BLOCK) {
            bay.color = f.color;
            bay.packedCount = 0;
            bay.incomingCount = 0;
            bay.incomingColor = null;
            syncTruckPackedFlags(state);
            merged += 1;
          }
        }
        state.beltFragments.splice(i, 1);
      }
    }
  }

  // 5. Win / Loss detection
  const load = state.beltFragments.length + state.pourStreams.length;
  if (state.clearedBlocks === state.totalBlocks && load === 0) {
    state.status = 'won';
    return { merged, completed: true, lost: false };
  }

  const anyMoving =
    state.pourStreams.length > 0 || state.beltFragments.some((f) => f.state === 'loading');
  const anyMergeable = state.beltFragments.some((f) =>
    state.trucks.some((tr) => findAcceptingCargoBay(tr, f.color, state) >= 0),
  );
  const roomLeft = state.maxBeltFragments - load;
  const anyPourable =
    roomLeft >= FRAGS_PER_BLOCK &&
    state.trucks.some((tr) => getExposedCargoBayIndex(tr) >= 0 && !isCargoTruckSorted(tr));

  if (!anyMoving && !anyMergeable && !anyPourable) {
    state.stuckTimer += dt;
    if (state.stuckTimer > 1.2) {
      state.status = 'jammed';
      return { merged, completed: false, lost: true };
    }
  } else {
    state.stuckTimer = 0;
  }

  return { merged, completed: false, lost: false };
}

export function applyCargoExtraBelt(state: ColourCargoState): boolean {
  if (state.extraSlotUsed || state.status !== 'playing') return false;
  state.extraSlotUsed = true;
  state.maxBeltFragments += FRAGS_PER_BLOCK;
  state.stuckTimer = 0;
  return true;
}

export function applyCargoMagnetPull(state: ColourCargoState): boolean {
  if (state.status !== 'playing') return false;
  for (const tr of state.trucks) {
    if (tr.bays.some((b) => b.incomingCount > 0 || b.packedCount > 0)) continue;
    const ex = getExposedCargoBayIndex(tr);
    const neededColor = ex === -1 ? tr.target : tr.bays[ex].color!;
    if (ex >= BAYS_PER_TRUCK - 1) continue;
    if (countUnclaimedBeltBeads(state, neededColor) < FRAGS_PER_BLOCK) continue;
    const onBeltCount = state.beltFragments.filter(
      (f) => f.state === 'belt' && f.color === neededColor,
    ).length;
    if (onBeltCount < FRAGS_PER_BLOCK) continue;

    let pulled = 0;
    for (let i = state.beltFragments.length - 1; i >= 0 && pulled < FRAGS_PER_BLOCK; i--) {
      if (state.beltFragments[i].state === 'belt' && state.beltFragments[i].color === neededColor) {
        state.beltFragments.splice(i, 1);
        pulled++;
      }
    }
    if (pulled === FRAGS_PER_BLOCK) {
      tr.bays[ex + 1].color = neededColor;
      tr.bays[ex + 1].packedCount = 0;
      tr.bays[ex + 1].incomingCount = 0;
      tr.bays[ex + 1].incomingColor = null;
      syncTruckPackedFlags(state);
      return true;
    }
  }
  return false;
}

export function applyCargoClearColor(state: ColourCargoState, color: ColorId): boolean {
  if (state.status !== 'playing') return false;
  let changed = false;
  for (let i = state.beltFragments.length - 1; i >= 0; i--) {
    if (state.beltFragments[i].state === 'belt' && state.beltFragments[i].color === color) {
      state.beltFragments.splice(i, 1);
      changed = true;
    }
  }
  state.activeMode = 'normal';
  state.stuckTimer = 0;
  return changed;
}

export function applyCargoShuffle(state: ColourCargoState): boolean {
  if (state.status !== 'playing') return false;
  const loose: ColorId[] = [];
  const slots: Array<{ truckIdx: number; bayIdx: number }> = [];
  state.trucks.forEach((tr, ti) => {
    if (isCargoTruckSorted(tr)) return;
    if (tr.bays.some((b) => b.incomingCount > 0 || b.packedCount > 0)) return;
    tr.bays.forEach((b, bi) => {
      if (b.color !== null) {
        loose.push(b.color);
        slots.push({ truckIdx: ti, bayIdx: bi });
      }
    });
  });
  if (loose.length < 2) return false;
  for (let i = loose.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [loose[i], loose[j]] = [loose[j], loose[i]];
  }
  slots.forEach((s, idx) => {
    state.trucks[s.truckIdx].bays[s.bayIdx].color = loose[idx];
  });
  syncTruckPackedFlags(state);
  state.stuckTimer = 0;
  return true;
}
