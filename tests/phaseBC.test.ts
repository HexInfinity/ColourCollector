import { describe, expect, it } from 'vitest';
import {
  applyConveyorExtraSlot,
  clearSortingTruck,
  createConveyorLevel,
  dispatchDockSlotToTruck,
  tapBeltCluster,
  tapSortingTruck,
  tickConveyorGame,
} from '../src/game/conveyorEngine';
import { canPickBox, createGameState, pickBox, tickGame } from '../src/game/engine';
import { getExposedCells } from '../src/game/exposure';
import { getLevel, HANDCRAFTED_LEVEL_COUNT } from '../src/game/levels';
import {
  canLaunchLoopBox,
  createLoopLevel,
  getEdgeExposedColors,
  launchFromQueue,
  tickLoopGame,
} from '../src/game/loopEngine';
import {
  applySortMove,
  canMoveSort,
  createSortLevel,
  isSortLayoutSolvable,
  splitIntoBalancedRows,
  undoSortMove,
} from '../src/game/sortEngine';
import type { DifficultyTier } from '../src/game/types';

function solveBalloonLevel(lvl: number, difficulty: DifficultyTier) {
  const def = getLevel(lvl, 'frontOnly', 'balloons', difficulty);
  const state = createGameState(def, 'balloons', difficulty);

  let iceCount = 0;
  for (const row of state.iceGrid) {
    for (const frozen of row) {
      if (frozen) iceCount++;
    }
  }
  const boxSum = state.columns.flat().reduce((acc, b) => acc + b.count, 0);
  expect(boxSum).toBe(state.totalPixels + iceCount);

  let guard = 0;
  while (state.status === 'playing' && guard < 2500) {
    guard++;
    let bestCol = -1;
    let lowestSeq = Infinity;
    for (let c = 0; c < 4; c++) {
      const top = state.columns[c][0];
      if (!top || !canPickBox(state, c, 0)) continue;
      const seq = Number(top.id.split('_').pop() ?? '9999');
      if (seq < lowestSeq) {
        lowestSeq = seq;
        bestCol = c;
      }
    }
    if (bestCol !== -1) {
      pickBox(state, bestCol, 0);
    }

    for (let t = 0; t < 200 && state.status === 'playing'; t++) {
      tickGame(state, 0.05, 2);
      if (state.ants.length === 0 && state.dispatchCooldowns.every((d) => d <= 0)) {
        break;
      }
    }
  }

  return state;
}

describe('Phase B: Loop Blaster 3-tier & shields mechanics', () => {
  it('sets 6/5/4 dock wells by tier and configures breakable edge shields', () => {
    const relaxed = createLoopLevel(4, 'relaxed');
    expect(relaxed.maxSlots).toBe(6);
    expect(relaxed.edgeShields).toHaveLength(0);

    const std = createLoopLevel(4, 'standard');
    expect(std.maxSlots).toBe(5);
    expect(std.edgeShields.some((s) => s.edge === 'top' && s.hp > 0)).toBe(true);

    const master = createLoopLevel(4, 'master');
    expect(master.maxSlots).toBe(4);
    expect(master.edgeShields.length).toBeGreaterThanOrEqual(2);

    // Exposed edge colors exclude shielded sides while bottom & left remain open
    const edgeColors = getEdgeExposedColors(master);
    expect(edgeColors.size).toBeGreaterThan(0);

    // Chip shields down via pops until broken
    const col = [0, 1, 2, 3].find((c) => canLaunchLoopBox(master, c, 0));
    expect(col).toBeDefined();
    expect(launchFromQueue(master, col!, 0)).toBe(true);
    for (let t = 0; t < 500; t++) {
      tickLoopGame(master, 0.016, 2);
    }
    expect(master.clearedPixels).toBeGreaterThan(0);
  });
});

describe('Phase B: Balloon Pop 3-tier solvability (Rope Anchors + 2-hit Metallic Balloons)', () => {
  it('solves all 15 handcrafted levels on Relaxed, Standard, and Master tiers', () => {
    for (const tier of ['relaxed', 'standard', 'master'] as DifficultyTier[]) {
      for (let lvl = 1; lvl <= HANDCRAFTED_LEVEL_COUNT; lvl++) {
        const state = solveBalloonLevel(lvl, tier);
        expect(state.status, `Balloon ${tier} lvl ${lvl}`).toBe('won');
        if (tier === 'master' && lvl >= 2) {
          expect(state.crates.length).toBeGreaterThanOrEqual(1);
          expect(state.crates.every((c) => c.hp === 0)).toBe(true);
        }
        const exposedAfter = getExposedCells(state.grid, 'frontOnly', state.crates);
        expect(exposedAfter).toHaveLength(0);
      }
    }
  });
});

describe('Phase C: 3D Container Sort (balanced shelves & Master padlocks)', () => {
  it('balances rows symmetrically without orphan single-item rows', () => {
    expect(splitIntoBalancedRows([1, 2, 3, 4, 5, 6]).map((r) => r.length)).toEqual([3, 3]);
    expect(splitIntoBalancedRows([1, 2, 3, 4, 5, 6, 7]).map((r) => r.length)).toEqual([4, 3]);
    expect(splitIntoBalancedRows([1, 2, 3, 4, 5, 6, 7, 8]).map((r) => r.length)).toEqual([4, 4]);
    expect(splitIntoBalancedRows([1, 2, 3, 4, 5, 6, 7, 8, 9]).map((r) => r.length)).toEqual([
      3, 3, 3,
    ]);
  });

  it('enforces undo limits, padlocked Master buffers, and solves Levels 1-10 Master', () => {
    const relaxed = createSortLevel(3, 'liquid', 'relaxed');
    expect(relaxed.undosRemaining).toBeNull();
    expect(relaxed.containers.every((c) => !c.locked)).toBe(true);

    for (let lvl = 1; lvl <= 10; lvl++) {
      const master = createSortLevel(lvl, lvl % 2 === 0 ? 'nuts' : 'liquid', 'master');
      expect(master.undosRemaining).toBe(3);
      const lockedBuf = master.containers.find((c) => c.locked);
      expect(lockedBuf).toBeDefined();
      expect(lockedBuf?.unlockColor).toBeDefined();
      expect(
        isSortLayoutSolvable(master.containers, 1400),
        `Master sort lvl ${lvl}`,
      ).toBe(true);
    }

    // Verify unlocking locked buffer by completing its unlockColor stack
    const testUnlock = createSortLevel(1, 'nuts', 'master');
    const lockIdx = testUnlock.containers.findIndex((c) => c.locked);
    const keyCol = testUnlock.containers[lockIdx].unlockColor!;
    testUnlock.containers = [
      {
        id: 'k1',
        capacity: 4,
        items: [
          { id: 'a', color: keyCol },
          { id: 'b', color: keyCol },
          { id: 'c', color: keyCol },
        ],
      },
      { id: 'k2', capacity: 4, items: [{ id: 'd', color: keyCol }] },
      { id: 'klock', capacity: 4, items: [], locked: true, unlockColor: keyCol },
    ];
    expect(canMoveSort(testUnlock, 1, 2)).toBe(false);
    const mv = applySortMove(testUnlock, 1, 0);
    expect(mv?.unlockedBuffer).toBe(true);
    expect(testUnlock.containers[2].locked).toBe(false);
    expect(undoSortMove(testUnlock)).toBe(true);
    expect(testUnlock.undosRemaining).toBe(2);
    expect(testUnlock.containers[2].locked).toBe(true);
  });
});

describe('Phase C: Belt Triage (88-cube belt, manifests, dock overflow & rescue)', () => {
  it('spawns dense clustered belt, handles cluster-to-dock spill, dock dispatch, and truck cycling', () => {
    const state = createConveyorLevel(2, 'master');
    expect(state.beltItems.length).toBe(88);
    expect(state.maxSlots).toBe(4);
    expect(state.trucks.length).toBe(4);

    // Park 1 unmatched color cube on the belt -> spills into holding dock
    const unmatched = 'peach';
    state.beltItems[10].pos = 0.72;
    state.beltItems[10].color = unmatched;
    const spill = tapBeltCluster(state, 10);
    expect(spill.toDock).toBeGreaterThanOrEqual(1);
    expect(state.slots.some((s) => s?.color === unmatched)).toBe(true);

    // Match truck 0 color in holding dock and dispatch it cleanly onto truck 0
    const reqColor = state.trucks[0].targetColor;
    state.trucks[0].blocks = [];
    state.slots[1] = { id: 'hold_1', color: reqColor, remaining: 2, maxCount: 4 };
    const sent = dispatchDockSlotToTruck(state, 1);
    expect(sent).toBe(2);
    expect(state.slots[1]).toBeNull();

    // Advance until flying cubes land
    for (let t = 0; t < 25; t++) {
      tickConveyorGame(state, 0.05, 1);
    }
    expect(state.trucks[0].blocks.length).toBe(2);

    // Clear truck keeps manifest clean; Extra slot rescues
    expect(clearSortingTruck(state, 0)).toBe(true);
    expect(applyConveyorExtraSlot(state)).toBe(true);
    expect(state.maxSlots).toBe(5);

    // Put cube in Loading Zone and tap truck 1 to vacuum it
    const t1Color = state.trucks[1].blocks[0] ?? state.trucks[1].targetColor;
    state.beltItems[0] = { id: 'lz_1', color: t1Color, pos: 0.25, lateral: 0 };
    expect(tapSortingTruck(state, 1)).toBeGreaterThanOrEqual(1);
  });
});
