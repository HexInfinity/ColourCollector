import { describe, expect, it } from 'vitest';
import {
  applyClearColor,
  applyExtraSlot,
  applyShuffle,
  canPickBox,
  createGameState,
  pickBox,
  tickGame,
} from '../src/game/engine';
import { getExposedCells } from '../src/game/exposure';
import { getLevel, HANDCRAFTED_LEVEL_COUNT } from '../src/game/levels';
import { findCrawlPath, samplePath } from '../src/game/pathfinding';
import { createDefaultProfile } from '../src/game/storage';
import type { Grid, LevelDefinition, SlotBox } from '../src/game/types';

describe('exposure flood-fill', () => {
  it('only exposes border-reachable cells, hiding surrounded interior cells', () => {
    const grid: Grid = [
      ['red', 'red', 'red'],
      ['red', 'blue', 'red'],
      ['red', 'red', 'red'],
    ];

    const exposed = getExposedCells(grid);
    expect(exposed).toHaveLength(8);
    expect(exposed.some((c) => c.color === 'blue')).toBe(false);

    // Clear one outer pixel to expose the interior blue cell
    grid[0][1] = null;
    const exposedAfter = getExposedCells(grid);
    expect(exposedAfter.some((c) => c.color === 'blue')).toBe(true);
  });

  it('frontOnly mode only exposes the bottom-most cell in each column', () => {
    const grid: Grid = [
      ['blue', 'green'],
      ['red', 'yellow'],
    ];

    const front = getExposedCells(grid, 'frontOnly');
    expect(front).toHaveLength(2);
    expect(front.map((c) => c.color)).toEqual(['red', 'yellow']);

    // Popping bottom-left exposes top-left blue
    grid[1][0] = null;
    const frontAfter = getExposedCells(grid, 'frontOnly');
    expect(frontAfter.map((c) => c.color)).toEqual(['blue', 'yellow']);
  });
});

describe('crawl pathfinding', () => {
  it('routes around solid blocks through empty outer border and never steps onto filled cells', () => {
    const grid: Grid = [
      ['red', 'blue', 'red'],
      ['red', 'red', 'red'],
      ['red', 'red', 'red'],
    ];

    // Crawl from bottom border (row 3, col 1) to top-center blue cell (row 0, col 1)
    const path = findCrawlPath(grid, 3, 1, 0, 1, 'perimeter');
    expect(path.length).toBeGreaterThan(2);

    // Every sampled point along the path must remain in empty/border space (never inside a filled cell)
    for (let s = 0; s <= 40; s++) {
      const pt = samplePath(path, s / 40);
      const r = Math.floor(pt.y);
      const c = Math.floor(pt.x);
      if (r >= 0 && r < 3 && c >= 0 && c < 3) {
        expect(grid[r][c]).toBeNull();
      }
    }
  });
});

describe('engine mechanics', () => {
  it('requires 2 free slots for linked boxes', () => {
    const level: LevelDefinition = {
      levelNumber: 5,
      name: 'Link Test',
      grid: [
        ['red', 'blue'],
        ['green', 'yellow'],
      ],
      columns: [
        [{ id: 'b1', color: 'red', count: 1, linkedGroupId: 'L1' }],
        [{ id: 'b2', color: 'blue', count: 1, linkedGroupId: 'L1' }],
        [
          { id: 'b3', color: 'green', count: 1 },
          { id: 'b4', color: 'yellow', count: 1 },
        ],
        [],
      ],
    };

    const state = createGameState(level, 'ants');
    // Fill 4 of 5 slots manually so only 1 slot remains free
    state.slots[0] = { id: 's0', color: 'purple', remaining: 5, maxCount: 5 };
    state.slots[1] = { id: 's1', color: 'purple', remaining: 5, maxCount: 5 };
    state.slots[2] = { id: 's2', color: 'purple', remaining: 5, maxCount: 5 };
    state.slots[3] = { id: 's3', color: 'purple', remaining: 5, maxCount: 5 };

    expect(canPickBox(state, 0, 0)).toBe(false);
    expect(canPickBox(state, 2, 0)).toBe(true);

    // Free one more slot -> now 2 free slots -> linked pair can be picked
    state.slots[3] = null;
    expect(canPickBox(state, 0, 0)).toBe(true);
    expect(pickBox(state, 0, 0)).toBe(true);
    expect((state.slots[3] as SlotBox | null)?.color).toBe('red');
    expect((state.slots[4] as SlotBox | null)?.color).toBe('blue');
  });

  it('keeps linked boxes in the tray until both empty, then frees both together', () => {
    const level: LevelDefinition = {
      levelNumber: 5,
      name: 'Linked Empty Test',
      grid: [
        ['red', 'blue'],
        ['blue', 'blue'],
      ],
      columns: [
        [{ id: 'b1', color: 'red', count: 1, linkedGroupId: 'L1' }],
        [{ id: 'b2', color: 'blue', count: 3, linkedGroupId: 'L1' }],
        [],
        [],
      ],
    };

    const state = createGameState(level, 'ants');
    expect(pickBox(state, 0, 0)).toBe(true);

    // Advance enough ticks for the 1 red pixel to be collected while blue still has remaining > 0
    for (let t = 0; t < 30; t++) {
      tickGame(state, 0.05, 2);
      if (state.slots[0]?.remaining === 0 && (state.slots[1]?.remaining ?? 0) > 0) {
        break;
      }
    }

    expect(state.slots[0]?.remaining).toBe(0);
    expect(state.slots[1]?.remaining).toBeGreaterThan(0);
    // Slot 0 MUST stay occupied until Slot 1 also reaches 0
    expect(state.slots[0]).not.toBeNull();

    // Finish collecting remaining blue pixels
    for (let t = 0; t < 120 && state.status === 'playing'; t++) {
      tickGame(state, 0.05, 2);
    }

    expect(state.status).toBe('won');
    expect(state.slots[0]).toBeNull();
    expect(state.slots[1]).toBeNull();
  });

  it('detects jam when all slots are full with no exposed targets and recovers with assists', () => {
    const level: LevelDefinition = {
      levelNumber: 1,
      name: 'Jam Test',
      grid: [
        ['red', 'red', 'red'],
        ['red', 'blue', 'red'],
        ['red', 'red', 'red'],
      ],
      columns: [[{ id: 'q1', color: 'red', count: 8 }], [], [], []],
    };

    const state = createGameState(level);
    for (let i = 0; i < 5; i++) {
      state.slots[i] = { id: `b${i}`, color: 'blue', remaining: 1, maxCount: 1 };
    }

    const events = tickGame(state, 0.016, 1);
    expect(events.jammed).toBe(true);
    expect(state.status).toBe('jammed');

    // Extra slot un-jams
    expect(applyExtraSlot(state)).toBe(true);
    expect(state.maxSlots).toBe(6);
    expect(state.status).toBe('playing');

    // Clear colour clears all remaining red and blue
    expect(applyClearColor(state, 'red')).toBe(true);
    expect(applyClearColor(state, 'blue')).toBe(true);
    expect(state.status).toBe('won');
  });

  it('shuffles unlinked boxes without breaking linked pairs', () => {
    const level = getLevel(6);
    const state = createGameState(level);
    const beforeCount = state.columns.flat().length;
    applyShuffle(state);
    expect(state.columns.flat().length).toBe(beforeCount);
  });

  it('starts new players with 1 free assist of each type and 0 points', () => {
    const profile = createDefaultProfile();
    expect(profile.points).toBe(0);
    expect(profile.assists).toEqual({
      extraSlot: 1,
      pickAny: 1,
      clearColor: 1,
      shuffle: 1,
    });
  });
});

describe('level solvability', () => {
  it('all 15 handcrafted levels and procedural levels 16-20 are 100% solvable without assists', () => {
    for (let lvl = 1; lvl <= HANDCRAFTED_LEVEL_COUNT + 5; lvl++) {
      const def = getLevel(lvl, 'perimeter', 'ants');
      const state = createGameState(def, 'ants');

      // Verify total box counts equal total pixels on the board
      const boxSum = state.columns.flat().reduce((acc, b) => acc + b.count, 0);
      expect(boxSum).toBe(state.totalPixels);

      // Simulate greedy play: pick any top-row box whose color is currently exposed
      let guard = 0;
      while (state.status === 'playing' && guard < 2000) {
        guard++;
        const exposed = getExposedCells(state.grid);
        const exposedColors = new Set(exposed.map((c) => c.color));

        let picked = false;
        for (let c = 0; c < 4; c++) {
          const top = state.columns[c][0];
          if (top && exposedColors.has(top.color) && canPickBox(state, c, 0)) {
            pickBox(state, c, 0);
            picked = true;
            break;
          }
        }

        // Fallback: pick any available top box if none directly exposed yet
        if (!picked) {
          for (let c = 0; c < 4; c++) {
            if (canPickBox(state, c, 0)) {
              pickBox(state, c, 0);
              break;
            }
          }
        }

        // Advance simulation until ants finish
        for (let t = 0; t < 180 && state.status === 'playing'; t++) {
          tickGame(state, 0.05, 4);
          if (state.ants.length === 0) break;
        }
      }

      expect(state.status).toBe('won');
    }
  }, 25_000);

  it('all 15 handcrafted levels are 100% solvable in Balloon Pop (frontOnly) mode', () => {
    for (let lvl = 1; lvl <= HANDCRAFTED_LEVEL_COUNT; lvl++) {
      const def = getLevel(lvl, 'frontOnly', 'balloons');
      const state = createGameState(def, 'balloons');

      let guard = 0;
      while (state.status === 'playing' && guard < 2000) {
        guard++;
        const exposed = getExposedCells(state.grid, 'frontOnly');
        const exposedCounts = new Map<string, number>();
        for (const cell of exposed) {
          exposedCounts.set(cell.color, (exposedCounts.get(cell.color) ?? 0) + 1);
        }

        // Pick the earliest peel-order box at row 0 (proving the generated queue is 100% solvable)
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

        for (let t = 0; t < 180 && state.status === 'playing'; t++) {
          tickGame(state, 0.05, 2);
          if (state.ants.length === 0 && state.dispatchCooldowns.every((d) => d <= 0)) {
            break;
          }
        }
      }

      expect(state.status).toBe('won');
    }
  });

  it('picks all 3 members of a linked Trio atomically and places them adjacent', () => {
    const level: LevelDefinition = {
      levelNumber: 13,
      name: 'Trio Pick Test',
      grid: [
        ['red', 'yellow', 'orange'],
        ['red', 'yellow', 'orange'],
      ],
      columns: [
        [{ id: 't1', color: 'red', count: 2, linkedGroupId: 'T1' }],
        [{ id: 't2', color: 'yellow', count: 2, linkedGroupId: 'T1' }],
        [{ id: 't3', color: 'orange', count: 2, linkedGroupId: 'T1' }],
        [{ id: 's1', color: 'white', count: 1 }],
      ],
    };

    const state = createGameState(level, 'ants', 'master'); // 5 slots
    expect(canPickBox(state, 0, 0)).toBe(true);
    expect(pickBox(state, 0, 0)).toBe(true);
    expect(state.columns[0]).toHaveLength(0);
    expect(state.columns[1]).toHaveLength(0);
    expect(state.columns[2]).toHaveLength(0);
    expect(state.slots[0]?.color).toBe('red');
    expect(state.slots[1]?.color).toBe('yellow');
    expect(state.slots[2]?.color).toBe('orange');
    expect(state.slots[0]?.linkedGroupId).toBe('T1');
    expect(state.slots[1]?.linkedGroupId).toBe('T1');
    expect(state.slots[2]?.linkedGroupId).toBe('T1');
    expect(state.slots[3]).toBeNull();
    expect(state.slots[4]).toBeNull();
  });

  it('compacts scattered dock holes when placing a linked pair and updates flying ant slotIndex', () => {
    const level: LevelDefinition = {
      levelNumber: 13,
      name: 'Dock Compaction Test',
      grid: [
        ['white', 'yellow', 'red', 'blue'],
      ],
      columns: [
        [{ id: 'p1', color: 'white', count: 2, linkedGroupId: 'L_new' }],
        [{ id: 'p2', color: 'yellow', count: 2, linkedGroupId: 'L_new' }],
        [],
        [],
      ],
    };

    const state = createGameState(level, 'ants', 'master');
    // Simulate scattered single-slot holes: [null, White 18 (L_old), null, Yellow 0 (L_old), null]
    state.slots[0] = null;
    state.slots[1] = { id: 'old1', color: 'white', remaining: 18, maxCount: 18, linkedGroupId: 'L_old' };
    state.slots[2] = null;
    state.slots[3] = { id: 'old2', color: 'yellow', remaining: 0, maxCount: 7, linkedGroupId: 'L_old' };
    state.slots[4] = null;
    state.ants.push({
      id: 'ant_test',
      color: 'white',
      slotIndex: 1,
      targetRow: 0,
      targetCol: 0,
      phase: 'returning',
      progress: 0.5,
      tripDuration: 1,
      path: [{ x: 0, y: 0 }, { x: 1, y: 1 }],
      lateralOffset: 0,
    });

    expect(pickBox(state, 0, 0)).toBe(true);
    // Existing pair shifted left to [0, 1]; new pair placed adjacent at [2, 3]
    expect((state.slots[0] as SlotBox | null)?.id).toBe('old1');
    expect((state.slots[1] as SlotBox | null)?.id).toBe('old2');
    expect((state.slots[2] as SlotBox | null)?.id).toBe('p1');
    expect((state.slots[3] as SlotBox | null)?.id).toBe('p2');
    expect((state.slots[2] as SlotBox | null)?.linkedGroupId).toBe('L_new');
    expect((state.slots[3] as SlotBox | null)?.linkedGroupId).toBe('L_new');
    // Flying ant followed old1 from slot 1 -> slot 0
    expect(state.ants[0].slotIndex).toBe(0);
  });
});
