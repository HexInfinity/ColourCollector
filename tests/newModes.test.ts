import { describe, expect, it } from 'vitest';
import {
  clearSortingTruck,
  createConveyorLevel,
  shuffleBeltColors,
  tapSortingTruck,
  tickConveyorGame,
} from '../src/game/conveyorEngine';
import {
  createColourCargoLevel,
  FRAGS_PER_BLOCK,
  pourExposedCargoBlock,
  solveCargoState,
  tickColourCargo,
} from '../src/game/colourCargoEngine';
import {
  applyLoopClearColor,
  createLoopLevel,
  getEdgeExposedColors,
  launchFromQueue,
  launchFromSlot,
  tickLoopGame,
} from '../src/game/loopEngine';
import {
  addExtraSortContainer,
  applySortMove,
  canMoveSort,
  createSortLevel,
  findSortHint,
  undoSortMove,
} from '../src/game/sortEngine';

describe('sortEngine (Nuts & Bolts + Liquid 3D)', () => {
  it('generates valid levels, enforces color matching, reveals mystery nuts, and supports undo/hint/extra', () => {
    const state = createSortLevel(4, 'nuts');
    expect(state.containers.length).toBe(7); // 5 colored + 2 empty on Lv 4
    expect(state.containers.some((c) => c.items.some((i) => i.mystery))).toBe(true);

    const hint = findSortHint(state);
    expect(hint).not.toBeNull();
    if (hint) {
      expect(canMoveSort(state, hint.fromIdx, hint.toIdx)).toBe(true);
      const moved = applySortMove(state, hint.fromIdx, hint.toIdx);
      expect(moved).not.toBeNull();
      expect(state.moves).toBe(1);
      // Top nut on source bolt must never stay mystery after move
      const src = state.containers[hint.fromIdx];
      if (src.items.length > 0) {
        expect(src.items[src.items.length - 1].mystery).toBeFalsy();
      }
      expect(undoSortMove(state)).toBe(true);
      expect(state.containers.filter((c) => c.items.length === 0).length).toBe(2);
    }

    expect(addExtraSortContainer(state)).toBe(true);
    expect(state.containers.length).toBe(8);
  });

  it('wins when all containers are sorted by color', () => {
    const state = createSortLevel(1, 'liquid');
    // Manually arrange a single remaining move to win
    state.containers = [
      {
        id: 't0',
        capacity: 4,
        items: [
          { id: '1', color: 'red' },
          { id: '2', color: 'red' },
          { id: '3', color: 'red' },
        ],
      },
      {
        id: 't1',
        capacity: 4,
        items: [{ id: '4', color: 'red' }],
      },
      { id: 't2', capacity: 4, items: [] },
    ];
    const res = applySortMove(state, 1, 0);
    expect(res?.movedCount).toBe(1);
    expect(state.status).toBe('won');
  });
});

describe('loopEngine (Colour Loop Shooter)', () => {
  it('launches shooters clockwise around the board, fires projectiles, and recycles remaining ammo to slots', () => {
    const state = createLoopLevel(1);
    const edgeColors = getEdgeExposedColors(state);
    const matchingCol = [0, 1, 2, 3].find((c) => {
      const box = state.columns[c][0];
      return box && edgeColors.has(box.color);
    });
    expect(matchingCol).toBeDefined();
    expect(launchFromQueue(state, matchingCol!)).toBe(true);
    expect(state.conveyorShooters).toHaveLength(1);

    // Advance simulation across a lap at 60fps-like ticks so all lanes are visited
    for (let i = 0; i < 450 && state.status === 'playing'; i++) {
      tickLoopGame(state, 0.016, 1);
    }

    expect(state.clearedPixels).toBeGreaterThan(0);

    // Put a shooter in slot 0 and re-launch it
    state.slots[0] = { id: 'test_slot', color: 'blue', remaining: 2, maxCount: 2 };
    expect(launchFromSlot(state, 0)).toBe(true);
    expect(state.slots[0]).toBeNull();

    // Clear remaining blue color
    expect(applyLoopClearColor(state, 'blue')).toBe(true);
  });
});

describe('conveyorEngine (Conveyor Belt Sort)', () => {
  it('loads matching blocks from the belt into trucks and completes trucks at capacity 4', () => {
    const state = createConveyorLevel(1);
    // Ensure truck 0 has 3 red blocks and belt has at least 1 red block
    state.trucks[0].blocks = ['red', 'red', 'red'];
    state.beltItems[0].color = 'red';

    const pulled = tapSortingTruck(state, 0);
    expect(pulled).toBe(1);
    expect(state.flyingBlocks.length).toBe(1);

    // Tick until flying block lands in truck 0 and completes it
    for (let i = 0; i < 20; i++) {
      tickConveyorGame(state, 0.05, 1);
    }
    expect(state.trucksCleared).toBe(1);

    expect(shuffleBeltColors(state)).toBe(true);
    state.trucks[1].blocks = ['blue'];
    expect(clearSortingTruck(state, 1)).toBe(true);
    expect(state.trucks[1].blocks).toHaveLength(0);
  });
});

describe('colourCargoEngine (Colour Cargo 3D)', () => {
  it('generates BFS-solvable levels across difficulty tiers and pours 20-bead groups up to belt limit', () => {
    for (const lvl of [1, 2, 3, 5]) {
      const state = createColourCargoLevel(lvl, 'standard');
      const path = solveCargoState(
        state.trucks.map((t) => t.bays.map((b) => b.color)),
        state.trucks.map((t) => t.target),
        Math.floor(state.maxBeltFragments / FRAGS_PER_BLOCK),
      );
      expect(path.length).toBeGreaterThan(0);
    }

    const st = createColourCargoLevel(2, 'standard');
    expect(st.maxBeltFragments).toBe(100);
    expect(pourExposedCargoBlock(st, 0)).toBe(true);
    expect(st.pourStreams.length).toBe(FRAGS_PER_BLOCK);
    for (let i = 0; i < 30; i++) {
      tickColourCargo(st, 0.05, 1);
    }
    expect(st.beltFragments.length).toBe(FRAGS_PER_BLOCK);
  });

  it('never splits a 20-bead block across two competing trucks or allows pouring mid-load', () => {
    const st = createColourCargoLevel(1, 'master');
    // Force Truck 0 and Truck 1 to both have exposed green and room in bay[1],
    // while Truck 2 has green at its exposed bay[0] to pour onto the belt.
    st.trucks[0].bays = [
      { color: 'green', packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
    ];
    st.trucks[1].bays = [
      { color: 'green', packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
    ];
    st.trucks[2].bays = [
      { color: 'green', packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
    ];
    st.trucks[3].bays = [
      { color: 'red', packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
      { color: null, packed: false, incomingCount: 0, packedCount: 0, incomingColor: null },
    ];

    expect(pourExposedCargoBlock(st, 2)).toBe(true);

    let testedMidLoadGuard = false;
    for (let i = 0; i < 400; i++) {
      tickColourCargo(st, 0.05, 2);
      const loadingTruckIdx = st.trucks.findIndex((t) =>
        t.bays.some((b) => b.incomingCount > 0 || b.packedCount > 0),
      );
      if (loadingTruckIdx >= 0 && !testedMidLoadGuard) {
        expect(pourExposedCargoBlock(st, loadingTruckIdx)).toBe(false);
        testedMidLoadGuard = true;
      }
      if (st.beltFragments.length === 0 && st.pourStreams.length === 0) break;
    }

    expect(testedMidLoadGuard).toBe(true);
    expect(st.beltFragments.length).toBe(0);
    expect(st.pourStreams.length).toBe(0);
    const totalGreenBays = st.trucks.reduce(
      (acc, tr) => acc + tr.bays.filter((b) => b.color === 'green').length,
      0,
    );
    expect(totalGreenBays).toBe(3);
    for (const tr of st.trucks) {
      for (const b of tr.bays) {
        expect(b.incomingCount).toBe(0);
        expect(b.packedCount).toBe(0);
      }
    }
  });
});
