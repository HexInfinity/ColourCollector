import { describe, expect, it } from 'vitest';
import {
  canPickBox,
  createGameState,
  findLinkedPartner,
  pickBox,
  tickGame,
} from '../src/game/engine';
import { getExposedCells } from '../src/game/exposure';
import { getLevel, HANDCRAFTED_LEVEL_COUNT } from '../src/game/levels';
import { findCrawlPath } from '../src/game/pathfinding';
import { calculateLevelReward, DIFFICULTY_META, migrateProfile } from '../src/game/storage';
import type { DifficultyTier, GameState, Grid, LevelDefinition, SkinId } from '../src/game/types';

function solveColonyLevel(lvl: number, skin: SkinId, difficulty: DifficultyTier): GameState {
  const mode = skin === 'nanobots' ? 'perimeter8' : 'perimeter';
  const def = getLevel(lvl, mode, skin, difficulty);
  const state = createGameState(def, skin, difficulty);

  // Verify box supply counts exact match total pixels + frozen hits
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
    const exposed = getExposedCells(state.grid, state.exposureMode, state.crates);
    const exposedColors = new Set(exposed.map((c) => c.color));

    // Prefer top-row box in original causal peel sequence whose color is currently exposed
    let chosenCol = -1;
    let bestRank = Infinity;
    for (let c = 0; c < 4; c++) {
      const top = state.columns[c][0];
      if (!top || !canPickBox(state, c, 0)) continue;
      const seq = Number(top.id.split('_').pop() ?? '99999');
      const rank = exposedColors.has(top.color) ? seq : seq + 100000;
      if (rank < bestRank) {
        bestRank = rank;
        chosenCol = c;
      }
    }

    if (chosenCol !== -1) {
      pickBox(state, chosenCol, 0);
    }

    // Advance simulation until either active slots empty their outbound dispatches or one finishes
    for (let t = 0; t < 260 && state.status === 'playing'; t++) {
      tickGame(state, 0.05, 4);
      const allPendingDone = state.slots.every(
        (s) => s === null || (s.remaining === 0 && !s.linkedGroupId),
      );
      if (allPendingDone && state.ants.length === 0) break;
      if (
        state.ants.length === 0 &&
        state.slots.every((s) => s === null || s.isBlocked || s.remaining === 0)
      ) {
        break;
      }
    }
  }

  return state;
}

describe('Phase A profile migration & difficulty multipliers', () => {
  it('migrates legacy saved profile without losing levels, points, or assists', () => {
    const legacy = {
      currentLevel: 7,
      highestUnlockedLevel: 9,
      points: 450,
      skin: 'bees' as SkinId,
      assists: { extraSlot: 3, pickAny: 2, clearColor: 1, shuffle: 4 },
      modeProgress: {
        ants: { currentLevel: 4, highestUnlockedLevel: 6 },
        nanobots: { currentLevel: 2, highestUnlockedLevel: 2 },
        bees: { currentLevel: 7, highestUnlockedLevel: 9 },
        balloons: { currentLevel: 1, highestUnlockedLevel: 1 },
        nuts: { currentLevel: 3, highestUnlockedLevel: 5 },
        liquid: { currentLevel: 2, highestUnlockedLevel: 3 },
        loop: { currentLevel: 1, highestUnlockedLevel: 2 },
        conveyor: { currentLevel: 1, highestUnlockedLevel: 1 },
      },
      muted: true,
      speed2x: true,
    };

    const migrated = migrateProfile(legacy);
    expect(migrated.activeEngine).toBe('swarm');
    expect(migrated.swarmTheme).toBe('bees');
    expect(migrated.sorterTheme).toBe('nuts');
    expect(migrated.difficulty).toBe('standard');
    expect(migrated.points).toBe(450);
    expect(migrated.modeProgress.ants.highestUnlockedLevel).toBe(6);
    expect(migrated.modeProgress.bees.currentLevel).toBe(7);
    expect(migrated.muted).toBe(true);
    expect(migrated.speed2x).toBe(true);
  });

  it('applies 0.8x, 1.0x, and 1.5x point multipliers accurately', () => {
    expect(DIFFICULTY_META.relaxed.multiplier).toBe(0.8);
    expect(DIFFICULTY_META.standard.multiplier).toBe(1.0);
    expect(DIFFICULTY_META.master.multiplier).toBe(1.5);

    const std = calculateLevelReward(5, 2, 'standard'); // 100 + 75 + 40 = 215
    expect(std).toBe(215);
    expect(calculateLevelReward(5, 2, 'relaxed')).toBe(Math.round(215 * 0.8));
    expect(calculateLevelReward(5, 2, 'master')).toBe(Math.round(215 * 1.5));
  });
});

describe('Phase A mechanics: crates, frozen tiles & blocked slots', () => {
  it('cracks frozen tile on first hit before harvesting on second hit', () => {
    const grid: Grid = [['red', 'blue']];
    const level: LevelDefinition = {
      levelNumber: 1,
      name: 'Frost Test',
      grid,
      iceGrid: [[true, false]],
      crates: [],
      columns: [
        [{ id: 'b_1', color: 'red', count: 2 }],
        [{ id: 'b_2', color: 'blue', count: 1 }],
        [],
        [],
      ],
      difficulty: 'master',
    };

    const state = createGameState(level, 'ants', 'master');
    expect(state.maxSlots).toBe(4);
    expect(pickBox(state, 0, 0)).toBe(true);

    let cracked = 0;
    for (let t = 0; t < 200 && state.clearedPixels < 1; t++) {
      const ev = tickGame(state, 0.05, 2);
      cracked += ev.iceCracked;
    }

    expect(cracked).toBe(1);
    expect(state.iceGrid[0][0]).toBe(false);
    expect(state.grid[0][0]).toBeNull();
    expect(state.clearedPixels).toBe(1);
  });

  it('blocks exposure & pathfinding with active crate and breaks it via nearby harvests', () => {
    // 3x3 ring of red around a crate at (1, 1) with distance <= 4
    const grid: Grid = [
      ['red', 'red', 'red'],
      ['red', null, 'red'],
      ['red', 'red', 'red'],
    ];
    const level: LevelDefinition = {
      levelNumber: 3,
      name: 'Crate Test',
      grid,
      iceGrid: grid.map((r) => r.map(() => false)),
      crates: [{ id: 'c1', row: 1, col: 1, hp: 2, maxHp: 2 }],
      columns: [[{ id: 'b1', color: 'red', count: 8 }], [], [], []],
      difficulty: 'standard',
    };

    // Crate at (1,1) prevents walking through (1,1) initially
    const blockedExposure = getExposedCells(level.grid, 'perimeter', level.crates);
    expect(blockedExposure).toHaveLength(8);
    const pathBefore = findCrawlPath(level.grid, 3, 1, 1, 1, 'perimeter', level.crates);
    expect(pathBefore.length).toBeGreaterThanOrEqual(2);

    const state = createGameState(level, 'ants', 'standard');
    expect(state.maxSlots).toBe(5);
    expect(pickBox(state, 0, 0)).toBe(true);

    let broken = 0;
    for (let t = 0; t < 300 && state.status === 'playing'; t++) {
      const ev = tickGame(state, 0.05, 2);
      broken += ev.crateBroken;
    }

    expect(broken).toBe(1);
    expect(state.crates[0].hp).toBe(0);
    expect(state.status).toBe('won');
  });

  it('flags slot.isBlocked when no matching exposed targets remain', () => {
    const level: LevelDefinition = {
      levelNumber: 1,
      name: 'Blocked Slot Test',
      grid: [
        ['red', 'red', 'red'],
        ['red', 'blue', 'red'],
        ['red', 'red', 'red'],
      ],
      columns: [
        [{ id: 'b1', color: 'blue', count: 1 }],
        [{ id: 'b2', color: 'red', count: 8 }],
        [],
        [],
      ],
    };

    const state = createGameState(level, 'ants', 'master');
    expect(pickBox(state, 0, 0)).toBe(true);
    expect(state.slots[0]?.isBlocked).toBe(true);

    // Unblock by picking red to eat into center blue
    expect(pickBox(state, 1, 0)).toBe(true);
    for (let t = 0; t < 250 && state.status === 'playing'; t++) {
      tickGame(state, 0.05, 2);
    }
    expect(state.status).toBe('won');
  });

  it('tracks linked partners across asymmetric depths and unlocks once both reach row 0', () => {
    const level: LevelDefinition = {
      levelNumber: 7,
      name: 'Diagonal Link Test',
      grid: [
        ['red', 'blue'],
        ['green', 'purple'],
        ['white', 'yellow'],
      ],
      columns: [
        [{ id: 'b1', color: 'white', count: 2, linkedGroupId: 'L_DIAG' }],
        [
          { id: 'blocker_1', color: 'red', count: 1 },
          { id: 'blocker_2', color: 'green', count: 1 },
          { id: 'blocker_3', color: 'yellow', count: 1 },
          { id: 'b2', color: 'purple', count: 2, linkedGroupId: 'L_DIAG' },
        ],
        [],
        [],
      ],
      difficulty: 'standard',
    };

    const state = createGameState(level, 'ants', 'standard');
    const partnerBefore = findLinkedPartner(state.columns, 0, 0, 'L_DIAG');
    expect(partnerBefore?.col).toBe(1);
    expect(partnerBefore?.row).toBe(3); // Buried below visible 3 rows!
    expect(canPickBox(state, 0, 0)).toBe(false);

    // Clear the 3 blockers in column 2 (one by one -> asymmetric diagonal, then level)
    expect(pickBox(state, 1, 0)).toBe(true);
    expect(findLinkedPartner(state.columns, 0, 0, 'L_DIAG')?.row).toBe(2);
    expect(canPickBox(state, 0, 0)).toBe(false);

    expect(pickBox(state, 1, 0)).toBe(true);
    expect(findLinkedPartner(state.columns, 0, 0, 'L_DIAG')?.row).toBe(1);
    expect(canPickBox(state, 0, 0)).toBe(false);

    expect(pickBox(state, 1, 0)).toBe(true);
    expect(findLinkedPartner(state.columns, 0, 0, 'L_DIAG')?.row).toBe(0);
    expect(canPickBox(state, 0, 0)).toBe(true);
    expect(pickBox(state, 0, 0)).toBe(true);
    expect(state.slots[3]?.linkedGroupId).toBe('L_DIAG');
    expect(state.slots[4]?.linkedGroupId).toBe('L_DIAG');
  });
});

describe('Phase A 3-tier solvability guardrail', () => {
  it('solves all 15 handcrafted Colony Swarm levels on Relaxed (6 wells)', () => {
    for (let lvl = 1; lvl <= HANDCRAFTED_LEVEL_COUNT; lvl++) {
      const state = solveColonyLevel(lvl, 'ants', 'relaxed');
      expect(state.status, `Relaxed lvl ${lvl}`).toBe('won');
      expect(state.maxSlots).toBe(6);
    }
  }, 25_000);

  it('solves all 15 handcrafted Colony Swarm levels on Standard (5 wells + crates + links)', () => {
    for (let lvl = 1; lvl <= HANDCRAFTED_LEVEL_COUNT; lvl++) {
      const state = solveColonyLevel(lvl, 'ants', 'standard');
      expect(state.status, `Standard lvl ${lvl}`).toBe('won');
      expect(state.maxSlots).toBe(5);
    }
  }, 25_000);

  it('solves all 15 handcrafted Colony Swarm levels on Master (4 wells + crates + links + ice)', () => {
    for (let lvl = 1; lvl <= HANDCRAFTED_LEVEL_COUNT; lvl++) {
      const state = solveColonyLevel(lvl, 'ants', 'master');
      expect(state.status, `Master lvl ${lvl}`).toBe('won');
      expect(state.maxSlots).toBe(4);
    }
  }, 25_000);

  it('solves Nanobots and Bees on Master tier across representative levels', () => {
    for (const skin of ['nanobots', 'bees'] as SkinId[]) {
      for (const lvl of [1, 3, 6, 10, 15]) {
        const state = solveColonyLevel(lvl, skin, 'master');
        expect(state.status, `${skin} master lvl ${lvl}`).toBe('won');
      }
    }
  }, 25_000);
});
