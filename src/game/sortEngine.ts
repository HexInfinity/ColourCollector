import { PALETTE_LIST } from './palette';
import type { ColorId, DifficultyTier } from './types';

export interface SortItem {
  id: string;
  color: ColorId;
  mystery?: boolean;
}

export interface SortContainer {
  id: string;
  items: SortItem[];
  capacity: number;
  locked?: boolean;
  unlockColor?: ColorId;
}

export interface SortGameState {
  variant: 'nuts' | 'liquid';
  difficulty: DifficultyTier;
  levelNumber: number;
  containers: SortContainer[];
  selectedIdx: number | null;
  history: SortContainer[][];
  extraAdded: boolean;
  undosRemaining: number | null;
  status: 'playing' | 'won';
  moves: number;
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

function cloneContainers(containers: SortContainer[]): SortContainer[] {
  return containers.map((c) => ({
    id: c.id,
    capacity: c.capacity,
    locked: c.locked,
    unlockColor: c.unlockColor,
    items: c.items.map((item) => ({ ...item })),
  }));
}

/** Splits containers into visually balanced multi-row shelves (never an orphan 5-over-1 layout). */
export function splitIntoBalancedRows<T>(items: T[]): T[][] {
  const n = items.length;
  if (n <= 4) return [items];
  if (n === 5) return [items.slice(0, 3), items.slice(3)];
  if (n === 6) return [items.slice(0, 3), items.slice(3)];
  if (n === 7) return [items.slice(0, 4), items.slice(4)];
  if (n === 8) return [items.slice(0, 4), items.slice(4)];
  if (n === 9) return [items.slice(0, 3), items.slice(3, 6), items.slice(6)];

  const rows = 3;
  const base = Math.floor(n / rows);
  const rem = n % rows;
  const out: T[][] = [];
  let cursor = 0;
  for (let r = 0; r < rows; r++) {
    const take = base + (r < rem ? 1 : 0);
    out.push(items.slice(cursor, cursor + take));
    cursor += take;
  }
  return out;
}

export function isContainerSolved(c: SortContainer): boolean {
  if (c.locked) return true;
  if (c.items.length === 0) return true;
  if (c.items.length !== c.capacity) return false;
  const first = c.items[0].color;
  return c.items.every((it) => it.color === first && !it.mystery);
}

export function checkSortWin(containers: SortContainer[]): boolean {
  return containers.every((c) => !c.locked && isContainerSolved(c));
}

function applyQuickSolveStep(containers: SortContainer[], fromIdx: number, toIdx: number): void {
  const from = containers[fromIdx];
  const to = containers[toIdx];
  const color = from.items[from.items.length - 1].color;
  while (
    from.items.length > 0 &&
    to.items.length < to.capacity &&
    from.items[from.items.length - 1].color === color &&
    !from.items[from.items.length - 1].mystery
  ) {
    to.items.push(from.items.pop()!);
  }
  if (from.items.length > 0) {
    from.items[from.items.length - 1].mystery = false;
  }
  for (const c of containers) {
    if (c.locked && c.unlockColor) {
      const unlocked = containers.some(
        (other) =>
          !other.locked &&
          other.items.length === other.capacity &&
          other.items.every((x) => x.color === c.unlockColor && !x.mystery),
      );
      if (unlocked) c.locked = false;
    }
  }
}

/** Bounded solver verifying a generated layout (including Master padlocked buffer) is cleanly solvable. */
export function isSortLayoutSolvable(
  initial: SortContainer[],
  maxNodes = 700,
): boolean {
  const start = cloneContainers(initial);
  const visited = new Set<string>();
  let nodes = 0;

  const sig = (cs: SortContainer[]) =>
    cs
      .map(
        (c) =>
          `${c.locked ? 'L' : 'O'}:${c.items
            .map((i) => `${i.color[0]}${i.mystery ? '?' : ''}`)
            .join('')}`,
      )
      .sort()
      .join('|');

  const dfs = (cs: SortContainer[], depth: number): boolean => {
    if (checkSortWin(cs)) return true;
    if (nodes >= maxNodes || depth > 75) return false;
    nodes++;

    const key = sig(cs);
    if (visited.has(key)) return false;
    visited.add(key);

    const moves: { from: number; to: number; score: number }[] = [];
    for (let i = 0; i < cs.length; i++) {
      const from = cs[i];
      if (from.locked || from.items.length === 0) continue;
      if (from.items.length === from.capacity && isContainerSolved(from)) continue;
      const top = from.items[from.items.length - 1];
      if (top.mystery) continue;

      const allSameFrom = from.items.every((x) => x.color === top.color && !x.mystery);
      for (let j = 0; j < cs.length; j++) {
        if (i === j) continue;
        const to = cs[j];
        if (to.locked || to.items.length >= to.capacity) continue;
        if (to.items.length === 0) {
          if (allSameFrom) continue; // pointless shuffle of pure stack into empty tube
          moves.push({ from: i, to: j, score: 1 });
        } else {
          const topTo = to.items[to.items.length - 1];
          if (!topTo.mystery && topTo.color === top.color) {
            moves.push({
              from: i,
              to: j,
              score: 10 + (to.items.every((x) => x.color === top.color) ? 5 : 0),
            });
          }
        }
      }
    }

    moves.sort((a, b) => b.score - a.score);
    for (const mv of moves) {
      const next = cloneContainers(cs);
      applyQuickSolveStep(next, mv.from, mv.to);
      if (dfs(next, depth + 1)) return true;
    }
    return false;
  };

  return dfs(start, 0);
}

export function createSortLevel(
  levelNumber: number,
  variant: 'nuts' | 'liquid',
  difficulty: DifficultyTier = 'standard',
): SortGameState {
  const safeLvl = Math.max(1, Math.floor(levelNumber));
  const rand = mulberry32(safeLvl * 1103515245 + (variant === 'nuts' ? 777 : 999));

  const numColors = Math.min(9, 4 + Math.floor((safeLvl - 1) / 2));
  const capacity = 4;

  const poolColors = [...PALETTE_LIST]
    .filter((p) => p.id !== 'white' && p.id !== 'dark')
    .sort(() => rand() - 0.5)
    .slice(0, numColors)
    .map((p) => p.id);

  const keyColor = poolColors[0];
  let chosenContainers: SortContainer[] = [];

  const buildAttempt = (biasKeyColorOnTop: boolean): SortContainer[] => {
    const items: SortItem[] = [];
    let seq = 1;
    for (const color of poolColors) {
      for (let k = 0; k < capacity; k++) {
        items.push({ id: `si_${safeLvl}_${seq++}`, color });
      }
    }

    for (let attempt = 0; attempt < 10; attempt++) {
      for (let i = items.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [items[i], items[j]] = [items[j], items[i]];
      }
      let anyAllSame = false;
      for (let c = 0; c < numColors; c++) {
        const slice = items.slice(c * capacity, (c + 1) * capacity);
        if (slice.every((x) => x.color === slice[0].color)) {
          anyAllSame = true;
          break;
        }
      }
      if (!anyAllSame) break;
    }

    if (biasKeyColorOnTop) {
      // Promote keyColor items toward upper stack slots (index 2 or 3) so 1-open-buffer can complete it cleanly
      const keyIndices: number[] = [];
      const nonKeyTopIndices: number[] = [];
      for (let idx = 0; idx < items.length; idx++) {
        const slotPos = idx % capacity;
        if (items[idx].color === keyColor && slotPos < 2) {
          keyIndices.push(idx);
        } else if (items[idx].color !== keyColor && slotPos >= 2) {
          nonKeyTopIndices.push(idx);
        }
      }
      const swaps = Math.min(keyIndices.length, nonKeyTopIndices.length);
      for (let k = 0; k < swaps; k++) {
        const a = keyIndices[k];
        const b = nonKeyTopIndices[k];
        [items[a], items[b]] = [items[b], items[a]];
      }
    }

    const containers: SortContainer[] = [];
    const allowMystery =
      (difficulty === 'standard' && safeLvl >= 3 && variant === 'nuts') ||
      (difficulty === 'standard' && safeLvl >= 4 && variant === 'liquid') ||
      (difficulty === 'master' && safeLvl >= 2);

    for (let c = 0; c < numColors; c++) {
      const stack = items.slice(c * capacity, (c + 1) * capacity);
      if (allowMystery && c >= Math.max(2, numColors - Math.floor(safeLvl / 2))) {
        for (let idx = 0; idx < stack.length - 1; idx++) {
          stack[idx].mystery = true;
        }
      }
      containers.push({
        id: `sc_${c}`,
        capacity,
        items: stack,
      });
    }

    containers.push({
      id: 'sc_empty_0',
      capacity,
      items: [],
    });
    containers.push({
      id: 'sc_empty_1',
      capacity,
      items: [],
      locked: difficulty === 'master',
      unlockColor: difficulty === 'master' ? keyColor : undefined,
    });

    return containers;
  };

  if (difficulty === 'master') {
    for (let tryIdx = 0; tryIdx < 32; tryIdx++) {
      const candidate = buildAttempt(tryIdx >= 6);
      if (isSortLayoutSolvable(candidate, 950)) {
        chosenContainers = candidate;
        break;
      }
    }
    if (chosenContainers.length === 0) {
      // Explicit guaranteed 5-move unlock bridge on sc_0..sc_3 into sc_empty_0
      const fb = buildAttempt(true);
      const nonKeyPool: { ci: number; ii: number }[] = [];
      for (let ci = 0; ci < numColors; ci++) {
        for (let ii = 0; ii < capacity; ii++) {
          if (fb[ci].items[ii].color !== keyColor) {
            nonKeyPool.push({ ci, ii });
          }
        }
      }
      const keyLocations: { ci: number; ii: number }[] = [];
      for (let ci = 0; ci < numColors; ci++) {
        for (let ii = 0; ii < capacity; ii++) {
          if (fb[ci].items[ii].color === keyColor) {
            keyLocations.push({ ci, ii });
          }
        }
      }
      const targets = [
        { ci: 0, ii: 3 },
        { ci: 1, ii: 3 },
        { ci: 2, ii: 3 },
        { ci: 3, ii: 2 },
      ];
      for (let k = 0; k < Math.min(4, keyLocations.length); k++) {
        const dst = targets[k];
        if (fb[dst.ci].items[dst.ii].color !== keyColor) {
          const src = keyLocations.find(
            (loc) =>
              !targets.some((t, ti) => ti < k && t.ci === loc.ci && t.ii === loc.ii),
          );
          if (src) {
            const tmp = fb[dst.ci].items[dst.ii];
            fb[dst.ci].items[dst.ii] = fb[src.ci].items[src.ii];
            fb[src.ci].items[src.ii] = tmp;
          }
        }
        fb[dst.ci].items[dst.ii].mystery = false;
      }
      if (numColors >= 4) {
        const matchColor = fb[0].items[2].color;
        const donor = nonKeyPool.find(
          (loc) =>
            fb[loc.ci].items[loc.ii].color === matchColor &&
            !(loc.ci === 0 && loc.ii === 2) &&
            !targets.some((t) => t.ci === loc.ci && t.ii === loc.ii),
        );
        if (donor) {
          const tmp = fb[3].items[3];
          fb[3].items[3] = fb[donor.ci].items[donor.ii];
          fb[donor.ci].items[donor.ii] = tmp;
        }
        fb[3].items[3].mystery = false;
        fb[0].items[2].mystery = false;
      }
      chosenContainers = fb;
    }
  } else {
    chosenContainers = buildAttempt(false);
  }

  return {
    variant,
    difficulty,
    levelNumber: safeLvl,
    containers: chosenContainers,
    selectedIdx: null,
    history: [],
    extraAdded: false,
    undosRemaining:
      difficulty === 'relaxed' ? null : difficulty === 'master' ? 3 : 5,
    status: 'playing',
    moves: 0,
  };
}

export function canMoveSort(
  state: SortGameState,
  fromIdx: number,
  toIdx: number,
): boolean {
  if (state.status !== 'playing') return false;
  if (fromIdx === toIdx) return false;
  const from = state.containers[fromIdx];
  const to = state.containers[toIdx];
  if (!from || !to) return false;
  if (from.locked || to.locked) return false;
  if (from.items.length === 0) return false;
  if (to.items.length >= to.capacity) return false;

  const topFrom = from.items[from.items.length - 1];
  if (topFrom.mystery) return false;

  if (to.items.length === 0) return true;
  const topTo = to.items[to.items.length - 1];
  if (topTo.mystery) return false;
  return topFrom.color === topTo.color;
}

export function applySortMove(
  state: SortGameState,
  fromIdx: number,
  toIdx: number,
): { movedCount: number; color: ColorId; unlockedBuffer: boolean } | null {
  if (!canMoveSort(state, fromIdx, toIdx)) return null;

  state.history.push(cloneContainers(state.containers));
  const from = state.containers[fromIdx];
  const to = state.containers[toIdx];
  const topColor = from.items[from.items.length - 1].color;

  let movedCount = 0;
  while (
    from.items.length > 0 &&
    to.items.length < to.capacity &&
    from.items[from.items.length - 1].color === topColor &&
    !from.items[from.items.length - 1].mystery
  ) {
    const item = from.items.pop()!;
    to.items.push(item);
    movedCount++;
  }

  // Reveal newly exposed mystery layer
  if (from.items.length > 0) {
    from.items[from.items.length - 1].mystery = false;
  }

  // Unlock Master padlocked buffer once its keyColor stack is completed
  let unlockedBuffer = false;
  for (const c of state.containers) {
    if (c.locked && c.unlockColor) {
      const keyComplete = state.containers.some(
        (other) =>
          !other.locked &&
          other.items.length === other.capacity &&
          other.items.every((it) => it.color === c.unlockColor && !it.mystery),
      );
      if (keyComplete) {
        c.locked = false;
        unlockedBuffer = true;
      }
    }
  }

  state.selectedIdx = null;
  state.moves++;

  if (checkSortWin(state.containers)) {
    state.status = 'won';
  }

  return { movedCount, color: topColor, unlockedBuffer };
}

export function undoSortMove(state: SortGameState): boolean {
  if (state.history.length === 0) return false;
  if (state.undosRemaining !== null) {
    if (state.undosRemaining <= 0) return false;
    state.undosRemaining--;
  }
  state.containers = state.history.pop()!;
  state.selectedIdx = null;
  state.status = 'playing';
  return true;
}

export function addExtraSortContainer(state: SortGameState): boolean {
  if (state.extraAdded) return false;
  state.extraAdded = true;
  state.containers.push({
    id: 'sc_extra',
    capacity: 4,
    items: [],
  });
  return true;
}

export function findSortHint(
  state: SortGameState,
): { fromIdx: number; toIdx: number } | null {
  const n = state.containers.length;

  // Pass 1: prefer stacking onto a matching non-empty container
  for (let i = 0; i < n; i++) {
    const from = state.containers[i];
    if (from.locked || from.items.length === 0 || isContainerSolved(from)) continue;
    for (let j = 0; j < n; j++) {
      if (i === j) continue;
      const to = state.containers[j];
      if (to.locked) continue;
      if (to.items.length > 0 && canMoveSort(state, i, j)) {
        return { fromIdx: i, toIdx: j };
      }
    }
  }

  // Pass 2: move from a mixed container into an unlocked empty container
  for (let i = 0; i < n; i++) {
    const from = state.containers[i];
    if (from.locked || from.items.length === 0 || isContainerSolved(from)) continue;
    const allSame = from.items.every(
      (it) => it.color === from.items[0].color && !it.mystery,
    );
    if (allSame) continue;
    for (let j = 0; j < n; j++) {
      const to = state.containers[j];
      if (!to.locked && to.items.length === 0 && canMoveSort(state, i, j)) {
        return { fromIdx: i, toIdx: j };
      }
    }
  }

  return null;
}
