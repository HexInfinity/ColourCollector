import { getExposedCells } from './exposure';
import type {
  ColorId,
  CrateBlocker,
  DifficultyTier,
  ExposureMode,
  Grid,
  LevelDefinition,
  SkinId,
  SupplyColumns,
} from './types';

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

const CHAR_MAP: Record<string, ColorId | null> = {
  '.': null,
  R: 'red',
  O: 'orange',
  Y: 'yellow',
  G: 'green',
  C: 'cyan',
  B: 'blue',
  P: 'purple',
  K: 'pink',
  N: 'brown',
  E: 'peach',
  D: 'dark',
  W: 'white',
};

function parseAsciiGrid(lines: string[]): Grid {
  return lines.map((line) =>
    line.split('').map((ch) => (ch in CHAR_MAP ? CHAR_MAP[ch] : null)),
  );
}

interface RawTemplate {
  name: string;
  art: string[];
}

const TEMPLATES: RawTemplate[] = [
  {
    name: 'Cozy Heart',
    art: [
      '..RR..RR..',
      '.RRRRRRRR.',
      'RRRRWRRRRR',
      'RRRWWWRRRR',
      'RRRRRRRRRR',
      '.RRRRRRRR.',
      '..RRRRRR..',
      '...RRRR...',
      '....RR....',
      '..........',
    ],
  },
  {
    name: 'Juicy Strawberry',
    art: [
      '...GGGG...',
      '..GGGGGG..',
      '..RRRRRR..',
      '.RRYRRRRY.',
      '.RRRRRRRR.',
      '.RRYRRYRR.',
      '..RRRRRR..',
      '..RRYRRR..',
      '...RRRR...',
      '....RR....',
    ],
  },
  {
    name: 'Sunny Sunflower',
    art: [
      '....YYYY....',
      '..YYYYYYYY..',
      '.YYYNNNNYYY.',
      '.YYNNNNNNYY.',
      'YYNNDDDDNNYY',
      'YYNNDDDDNNYY',
      '.YYNNNNNNYY.',
      '.YYYNNNNYYY.',
      '..YYYYYYYY..',
      '....YGGY....',
      '...GGGGGG...',
      '....GGGG....',
    ],
  },
  {
    name: 'Forest Mushroom',
    art: [
      '...RRRRRR...',
      '..RRWRRWRR..',
      '.RRRRWRRRRR.',
      '.RWRRRRRRWR.',
      'RRRRRRRRRRRR',
      'RRRRRRRRRRRR',
      '...EEEEEE...',
      '...EEDDEE...',
      '...EEEEEE...',
      '..GEEEEEEGG.',
      '..GGGGGGGG..',
      '...GGGGGG...',
    ],
  },
  {
    name: 'Honey Bee',
    art: [
      '...CC..CC...',
      '..CCCC.CCC..',
      '..CCCCCCCC..',
      '...DDDDDD...',
      '..YYYYYYYY..',
      '.DDYYYYYYDD.',
      '.YYYYDDYYYY.',
      '.DDYYYYYYDD.',
      '..YYYYYYYY..',
      '...DDDDDD...',
      '.....DD.....',
      '............',
    ],
  },
  {
    name: 'Space Rocket',
    art: [
      '.....RR.....',
      '....RRRR....',
      '...RWWWWR...',
      '...WWCCWW...',
      '..WWWWWWWW..',
      '..WWCCCCWW..',
      '..WWWWWWWW..',
      '.RRWWWWWWWR.',
      '.RRWWWWWWWR.',
      '....OOOO....',
      '...OOYYOO...',
      '....YYYY....',
    ],
  },
  {
    name: 'Cute Cat',
    art: [
      '..DD......DD..',
      '.DKDD....DDKD.',
      '.DDDDDDDDDDDD.',
      'DDDDDDDDDDDDDD',
      'DDYYDDDDDDYYDD',
      'DDYYDDDDDDYYDD',
      'DDDDDDKKDDDDDD',
      'DDDDDDDDDDDDDD',
      '.DDDDWWWWDDDD.',
      '..DDDDDDDDDD..',
      '..PPPPPPPPPP..',
      '.PPPPYYYYPPPP.',
      '..PPPPPPPPPP..',
      '..............',
    ],
  },
  {
    name: 'Sparkling Gem',
    art: [
      '...CCCCCC...',
      '..CCWWWWCC..',
      '.CCBBBBBBCC.',
      'CCBBWWWWBBCC',
      'CBBBBBBBBBBC',
      '.CBBBBBBBBC.',
      '..CBBBBBBC..',
      '...CBBBBC...',
      '....CBBC....',
      '.....CC.....',
      '............',
      '............',
    ],
  },
  {
    name: 'Royal Crown',
    art: [
      '.Y....YY....Y.',
      '.YY..YYYY..YY.',
      '.YYYYYYYYYYYY.',
      'YYYYRYYYYRYYYY',
      'YYYYYYYYYYYYYY',
      'YYBYYYYYYYYBYY',
      'YYYYYYYYYYYYYY',
      'YYYYGYYYYGYYYY',
      'YYYYYYYYYYYYYY',
      '.PPPPPPPPPPPP.',
      '.PPYYPPPPYYPP.',
      '.PPPPPPPPPPPP.',
      '..............',
      '..............',
    ],
  },
  {
    name: 'Tropical Pineapple',
    art: [
      '....G..G.G....',
      '...GGG.GGG....',
      '..GGGGGGGGG...',
      '...GGGGGGG....',
      '...OOOOOOO....',
      '..OOYOOOYOO...',
      '..OOOOOOOOO...',
      '..OOYOOOYOO...',
      '..OOOOOOOOO...',
      '..OOYOOOYOO...',
      '...OOOOOOO....',
      '....OOOOO.....',
      '.....OOO......',
      '..............',
    ],
  },
  {
    name: 'Friendly Frog',
    art: [
      '..GGG....GGG..',
      '.GWDDG..GDDWG.',
      '.GGGGGGGGGGGG.',
      'GGGGGGGGGGGGGG',
      'GGGGGGGGGGGGGG',
      'GGKGGGGGGGGKGG',
      '.GEEEEEEEEEEG.',
      '..EEEEEEEEEE..',
      '..GGGGGGGGGG..',
      '.GGGGEEEEGGGG.',
      '.GGG.EEEE.GGG.',
      '.....GGGG.....',
      '..............',
      '..............',
    ],
  },
  {
    name: 'Sunset Sailboat',
    art: [
      '......WW......',
      '.....WWWW.....',
      '....WWWWWW....',
      '...WWWWWWWW...',
      '..WWWWWWWWWW..',
      '..RRRRRRRRRR..',
      '......NN......',
      '.NNNNNNNNNNNN.',
      '..NNNNNNNNNN..',
      'CCBBBBBBBBBBCC',
      'BBBBBBBBBBBBBB',
      'CCBBBBBBBBBBCC',
      '..............',
      '..............',
    ],
  },
  {
    name: 'Rainbow Cupcake',
    art: [
      '......RR......',
      '.....RRRR.....',
      '....KKKKKK....',
      '...KKWKKWKK...',
      '..PPPPPPPPPP..',
      '.CCCCCCCCCCCC.',
      '.YYYYYYYYYYYY.',
      '..NNNNNNNNNN..',
      '..NOONNNNOON..',
      '..NNNNNNNNNN..',
      '...NNNNNNNN...',
      '...NNNNNNNN...',
      '..............',
      '..............',
    ],
  },
  {
    name: 'Retro Robot',
    art: [
      '......YY......',
      '......CC......',
      '..CCCCCCCCCC..',
      '..CBBBBBBBBC..',
      '..CBYYBBYYBC..',
      '..CBBBBBBBBC..',
      '..CBWWWWWWBC..',
      '....CCCCCC....',
      '.OOCCCCCCCCOO.',
      '.OOCCRRRRCCOO.',
      '..CCCCCCCCCC..',
      '...CC....CC...',
      '..DDD....DDD..',
      '..............',
    ],
  },
  {
    name: 'Cosmic Butterfly',
    art: [
      '..PPP......PPP..',
      '.PPPPK....KPPPP.',
      'PPPYYPP..PPYYPPP',
      'PPYYYYPDDPYYYYPP',
      'PPPPPPPDDPPPPPPP',
      '.PPPPPPDDPPPPPP.',
      '..CCPPPDDPPPCC..',
      '..CCCPDDDDPCCC..',
      '..CCCCCCCCCCCC..',
      '...CCCYDDYCCC...',
      '....CC.DD.CC....',
      '.......DD.......',
      '................',
      '................',
      '................',
      '................',
    ],
  },
];

/**
 * Upscales a pixel-art grid 2x with Scale2x-style diagonal edge smoothing
 * so pictures have rich 20x20 to 32x32 detail like Image B.
 */
function upscaleGrid2x(src: Grid): Grid {
  const rows = src.length;
  const cols = rows > 0 ? src[0].length : 0;
  const out: Grid = Array.from({ length: rows * 2 }, () =>
    Array.from({ length: cols * 2 }, () => null),
  );

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const center = src[r][c];
      const up = r > 0 ? src[r - 1][c] : null;
      const down = r < rows - 1 ? src[r + 1][c] : null;
      const left = c > 0 ? src[r][c - 1] : null;
      const right = c < cols - 1 ? src[r][c + 1] : null;

      // Sub-quadrants: top-left, top-right, bottom-left, bottom-right
      out[r * 2][c * 2] =
        up !== null && left !== null && up === left && up !== down && left !== right
          ? up
          : center;
      out[r * 2][c * 2 + 1] =
        up !== null && right !== null && up === right && up !== down && right !== left
          ? up
          : center;
      out[r * 2 + 1][c * 2] =
        down !== null && left !== null && down === left && down !== up && left !== right
          ? down
          : center;
      out[r * 2 + 1][c * 2 + 1] =
        down !== null && right !== null && down === right && down !== up && right !== left
          ? down
          : center;
    }
  }

  return out;
}

function generateProceduralGrid(levelNumber: number, rand: () => number): Grid {
  const size = levelNumber < 20 ? 24 : 28;
  const paletteChoices: ColorId[] = [
    'red',
    'orange',
    'yellow',
    'green',
    'cyan',
    'blue',
    'purple',
    'pink',
    'dark',
    'white',
  ];

  // Pick 5-7 colors for this level
  const shuffled = [...paletteChoices].sort(() => rand() - 0.5);
  const levelColors = shuffled.slice(0, 5 + (levelNumber % 3));

  const grid: Grid = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => null),
  );

  // Create symmetric pixel art motif
  const half = Math.ceil(size / 2);
  const centerR = (size - 1) / 2;
  const centerC = (size - 1) / 2;

  for (let r = 1; r < size - 1; r++) {
    for (let c = 1; c < half; c++) {
      const dist = Math.hypot(r - centerR, c - centerC) / (size * 0.45);
      if (dist < 0.95 && rand() > dist * 0.45) {
        const ringIdx = Math.min(
          levelColors.length - 1,
          Math.floor(dist * levelColors.length + rand() * 0.6),
        );
        const color = levelColors[ringIdx];
        grid[r][c] = color;
        grid[r][size - 1 - c] = color;
      }
    }
  }

  return grid;
}

/**
 * Generates a guaranteed solvable 4-column SupplyColumns queue by peeling
 * exposed pixels from the outside inward.
 */
function buildObstaclesAndIce(
  grid: Grid,
  levelNumber: number,
  difficulty: DifficultyTier,
  exposureMode: ExposureMode,
  rand: () => number,
): { iceGrid: boolean[][]; crates: CrateBlocker[] } {
  const rows = grid.length;
  const cols = rows > 0 ? grid[0].length : 0;
  const iceGrid = grid.map((row) => row.map(() => false));
  const crates: CrateBlocker[] = [];

  // Crates / Rope-Anchor Blockers: Standard (Lv 3+) & Master (Lv 2+)
  const wantCrates =
    difficulty === 'relaxed'
      ? 0
      : difficulty === 'standard'
        ? levelNumber >= 3
          ? levelNumber >= 8 && exposureMode !== 'frontOnly'
            ? 2
            : 1
          : 0
        : levelNumber >= 2
          ? levelNumber >= 6
            ? 2
            : 1
          : 0;

  if (wantCrates > 0 && rows >= 8 && cols >= 8) {
    const rMin =
      exposureMode === 'frontOnly' ? Math.floor(rows * 0.48) : Math.floor(rows * 0.25);
    const rMax =
      exposureMode === 'frontOnly' ? Math.floor(rows * 0.78) : Math.floor(rows * 0.72);
    const cMin =
      exposureMode === 'frontOnly' ? Math.floor(cols * 0.22) : Math.floor(cols * 0.25);
    const cMax =
      exposureMode === 'frontOnly' ? Math.floor(cols * 0.78) : Math.floor(cols * 0.72);

    const candidates: { row: number; col: number; nearby: number }[] = [];
    for (let r = rMin; r <= rMax; r++) {
      for (let c = cMin; c <= cMax; c++) {
        let nearby = 0;
        for (let nr = Math.max(0, r - 4); nr <= Math.min(rows - 1, r + 4); nr++) {
          for (let nc = Math.max(0, c - 4); nc <= Math.min(cols - 1, c + 4); nc++) {
            if (nr === r && nc === c) continue;
            if (grid[nr][nc] !== null && Math.abs(nr - r) + Math.abs(nc - c) <= 4) {
              // In frontOnly mode, only count front-accessible cells (at/below anchor row)
              if (exposureMode !== 'frontOnly' || (nc !== c ? nr >= r : nr > r)) {
                nearby++;
              }
            }
          }
        }
        const minReq = exposureMode === 'frontOnly' ? 7 : 6;
        if (nearby >= minReq) {
          candidates.push({ row: r, col: c, nearby });
        }
      }
    }

    for (let k = candidates.length - 1; k > 0; k--) {
      const j = Math.floor(rand() * (k + 1));
      [candidates[k], candidates[j]] = [candidates[j], candidates[k]];
    }

    for (const cand of candidates) {
      if (crates.length >= wantCrates) break;
      const tooClose = crates.some((existing) =>
        exposureMode === 'frontOnly'
          ? Math.abs(existing.col - cand.col) < 5
          : Math.abs(existing.row - cand.row) + Math.abs(existing.col - cand.col) <= 3,
      );
      if (tooClose) continue;

      // Carve crate cell out of collectible pixels so crates are dedicated obstacles
      grid[cand.row][cand.col] = null;
      const hp =
        exposureMode === 'frontOnly'
          ? Math.max(2, Math.min(5, Math.floor(cand.nearby * 0.35)))
          : Math.max(2, Math.min(7, Math.floor(cand.nearby * 0.35)));
      crates.push({
        id: `crate_${levelNumber}_${crates.length + 1}`,
        row: cand.row,
        col: cand.col,
        hp,
        maxHp: hp,
      });
    }
  }

  // Frozen / Metallic 2-hit tiles (~10% of filled cells) on Master tier
  if (difficulty === 'master') {
    const filled: [number, number][] = [];
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        if (grid[r][c] !== null) {
          filled.push([r, c]);
        }
      }
    }
    const targetIce = Math.max(3, Math.floor(filled.length * 0.1));
    for (let i = filled.length - 1; i > 0; i--) {
      const j = Math.floor(rand() * (i + 1));
      [filled[i], filled[j]] = [filled[j], filled[i]];
    }
    for (let i = 0; i < Math.min(targetIce, filled.length); i++) {
      const [r, c] = filled[i];
      iceGrid[r][c] = true;
    }
  }

  return { iceGrid, crates };
}

/**
 * Generates a 4-column supply queue guaranteed to be solvable by peeling the board
 * outside-in using currently exposed pixels, respecting crates, frozen tiles, and
 * linked pairs weighted by level number & difficulty tier.
 */
function buildSolvableQueue(
  grid: Grid,
  levelNumber: number,
  rand: () => number,
  exposureMode: ExposureMode = 'perimeter',
  difficulty: DifficultyTier = 'standard',
  iceGrid?: boolean[][],
  crates: CrateBlocker[] = [],
): SupplyColumns {
  const sim: Grid = grid.map((row) => [...row]);
  const simIce: boolean[][] = iceGrid
    ? iceGrid.map((row) => [...row])
    : grid.map((row) => row.map(() => false));
  const simCrates: CrateBlocker[] = crates.map((c) => ({ ...c }));

  const columns: SupplyColumns = [[], [], [], []];
  let boxSeq = 1;
  let linkSeq = 1;

  const baseMax = levelNumber <= 3 ? 26 : levelNumber <= 8 ? 34 : 42;
  const maxBatch = exposureMode === 'frontOnly' ? Math.min(18, baseMax) : baseMax;
  const minBatch = exposureMode === 'frontOnly' ? 4 : 10;
  const linkChance =
    difficulty === 'relaxed'
      ? 0
      : difficulty === 'master'
        ? levelNumber <= 2
          ? 0.12
          : levelNumber <= 6
            ? 0.22
            : 0.3
        : levelNumber <= 2
          ? 0
          : levelNumber <= 4
            ? 0.16
            : levelNumber <= 8
              ? 0.28
              : 0.4;

  const damageNearbyCrates = (r: number, c: number) => {
    for (const crate of simCrates) {
      if (crate.hp > 0 && Math.abs(r - crate.row) + Math.abs(c - crate.col) <= 4) {
        crate.hp--;
      }
    }
  };

  const countHits = (cand: { row: number; col: number }[]): number =>
    cand.reduce((sum, p) => sum + (simIce[p.row][p.col] ? 2 : 1), 0);

  const peelPerimeterHits = (
    cand: { row: number; col: number }[],
    targetHits: number,
  ): number => {
    let used = 0;
    for (const p of cand) {
      if (used >= targetHits) break;
      if (simIce[p.row][p.col]) {
        simIce[p.row][p.col] = false;
        used++;
        if (used >= targetHits) break;
      }
      sim[p.row][p.col] = null;
      damageNearbyCrates(p.row, p.col);
      used++;
    }
    return used;
  };

  while (true) {
    const exposed = getExposedCells(sim, exposureMode, simCrates);
    if (exposed.length === 0) break;

    const byColor = new Map<ColorId, { row: number; col: number }[]>();
    for (const cell of exposed) {
      const list = byColor.get(cell.color) ?? [];
      list.push({ row: cell.row, col: cell.col });
      byColor.set(cell.color, list);
    }

    const colors = Array.from(byColor.keys());
    // Sort each color's exposed cells bottom-first to match engine.ts targeting
    for (const list of byColor.values()) {
      list.sort((a, b) => b.row - a.row || a.col - b.col);
    }
    colors.sort((a, b) => (byColor.get(b)?.length ?? 0) - (byColor.get(a)?.length ?? 0));

    const equalPairs: [number, number][] = [];
    for (let c = 0; c < 3; c++) {
      if (columns[c].length === columns[c + 1].length) {
        equalPairs.push([c, c + 1]);
      }
    }

    // Progressively create linked pairs from two concurrently exposed colours
    if (linkChance > 0 && colors.length >= 2 && equalPairs.length > 0 && rand() < linkChance) {
      const colorA = colors[0];
      const colorB = colors[1 + Math.floor(rand() * (colors.length - 1))];
      const candA = byColor.get(colorA)!;
      const candB = byColor.get(colorB)!;

      // In frontOnly mode, avoid linking two colours if popping one uncovers the other in that column
      const nextNonNullAbove = (row: number, col: number): ColorId | null => {
        for (let rr = row - 1; rr >= 0; rr--) {
          if (sim[rr][col] !== null) return sim[rr][col];
        }
        return null;
      };
      const hasFrontCrossReveal =
        exposureMode === 'frontOnly' &&
        (candA.some((p) => nextNonNullAbove(p.row, p.col) === colorB) ||
          candB.some((p) => nextNonNullAbove(p.row, p.col) === colorA));

      if (!hasFrontCrossReveal) {
        const availA = countHits(candA);
        const availB = countHits(candB);
        const takeA =
          exposureMode === 'frontOnly' || availA <= minBatch
            ? availA
            : Math.min(availA, minBatch + Math.floor(rand() * (maxBatch - minBatch + 1)));
        const takeB =
          exposureMode === 'frontOnly' || availB <= minBatch
            ? availB
            : Math.min(availB, minBatch + Math.floor(rand() * (maxBatch - minBatch + 1)));

        let actualA = 0;
        let actualB = 0;
        const peelOneFrontHit = (targetColor: ColorId): boolean => {
          const cur = getExposedCells(sim, 'frontOnly', simCrates).filter(
            (p) => p.color === targetColor,
          );
          if (cur.length === 0) return false;
          cur.sort((a, b) => b.row - a.row || a.col - b.col);
          const { row, col } = cur[0];
          if (simIce[row][col]) {
            simIce[row][col] = false;
          } else {
            sim[row][col] = null;
            damageNearbyCrates(row, col);
          }
          return true;
        };
        if (exposureMode === 'frontOnly') {
          for (let k = 0; k < takeA; k++) {
            if (!peelOneFrontHit(colorA)) break;
            actualA++;
          }
          for (let k = 0; k < takeB; k++) {
            if (!peelOneFrontHit(colorB)) break;
            actualB++;
          }
        } else {
          actualA = peelPerimeterHits(candA, takeA);
          actualB = peelPerimeterHits(candB, takeB);
        }

        if (actualA > 0 && actualB > 0) {
          const [c1, c2] = equalPairs[Math.floor(rand() * equalPairs.length)];
          const linkId = `link_${levelNumber}_${linkSeq++}`;
          columns[c1].push({
            id: `box_${levelNumber}_${boxSeq++}`,
            color: colorA,
            count: actualA,
            linkedGroupId: linkId,
          });
          columns[c2].push({
            id: `box_${levelNumber}_${boxSeq++}`,
            color: colorB,
            count: actualB,
            linkedGroupId: linkId,
          });
          continue;
        }
      }
    }

    // Single box peel
    const pickIdx = rand() < 0.65 ? 0 : Math.floor(rand() * colors.length);
    const chosenColor = colors[pickIdx];
    const candidates = byColor.get(chosenColor)!;
    const availHits = countHits(candidates);

    const takeCount =
      exposureMode === 'frontOnly' || availHits <= minBatch
        ? availHits
        : Math.min(availHits, minBatch + Math.floor(rand() * (maxBatch - minBatch + 1)));

    let actualUsed = 0;
    if (exposureMode === 'frontOnly') {
      // Peel dynamically matching engine.ts row-first targeting & 2-hit ice/armored shells
      for (let k = 0; k < takeCount; k++) {
        const curExposed = getExposedCells(sim, 'frontOnly', simCrates).filter(
          (p) => p.color === chosenColor,
        );
        if (curExposed.length === 0) break;
        curExposed.sort((a, b) => b.row - a.row || a.col - b.col);
        const { row, col } = curExposed[0];
        if (simIce[row][col]) {
          simIce[row][col] = false;
        } else {
          sim[row][col] = null;
          damageNearbyCrates(row, col);
        }
        actualUsed++;
      }
    } else {
      actualUsed = peelPerimeterHits(candidates, takeCount);
    }

    const minLen = Math.min(
      columns[0].length,
      columns[1].length,
      columns[2].length,
      columns[3].length,
    );
    const shortCols = [0, 1, 2, 3].filter((c) => columns[c].length <= minLen + 1);
    const chosenCol = shortCols[Math.floor(rand() * shortCols.length)];

    columns[chosenCol].push({
      id: `box_${levelNumber}_${boxSeq++}`,
      color: chosenColor,
      count: actualUsed,
    });
  }

  return columns;
}

export const HANDCRAFTED_LEVEL_COUNT = TEMPLATES.length;

const SKIN_TEMPLATE_ORDER: Partial<Record<SkinId, number[]>> = {
  ants: [3, 1, 9, 10, 0, 2, 6, 4, 11, 12, 7, 8, 5, 13, 14],
  nanobots: [13, 7, 5, 8, 14, 11, 6, 0, 2, 3, 1, 4, 9, 10, 12],
  bees: [2, 4, 14, 1, 3, 10, 9, 0, 12, 6, 7, 8, 11, 5, 13],
  balloons: [12, 0, 7, 11, 8, 5, 1, 2, 6, 9, 10, 13, 3, 4, 14],
  loop: [7, 14, 5, 0, 8, 13, 2, 6, 10, 12, 1, 3, 4, 9, 11],
};

export function getLevel(
  levelNumber: number,
  exposureMode: ExposureMode = 'perimeter',
  skin: SkinId = 'ants',
  difficulty: DifficultyTier = 'standard',
): LevelDefinition {
  const safeNum = Math.max(1, Math.floor(levelNumber));
  const skinSeedOffset =
    skin === 'ants'
      ? 101
      : skin === 'nanobots'
        ? 211
        : skin === 'bees'
          ? 307
          : skin === 'balloons'
            ? 401
            : 509;
  const rand = mulberry32(safeNum * 2654435761 + skinSeedOffset);

  if (safeNum <= TEMPLATES.length) {
    const order = SKIN_TEMPLATE_ORDER[skin] ?? SKIN_TEMPLATE_ORDER.ants!;
    const tpl = TEMPLATES[order[safeNum - 1]];
    const grid = upscaleGrid2x(parseAsciiGrid(tpl.art));
    const { iceGrid, crates } = buildObstaclesAndIce(
      grid,
      safeNum,
      difficulty,
      exposureMode,
      rand,
    );
    const columns = buildSolvableQueue(
      grid,
      safeNum,
      rand,
      exposureMode,
      difficulty,
      iceGrid,
      crates,
    );
    return {
      levelNumber: safeNum,
      name: tpl.name,
      grid,
      iceGrid,
      crates,
      columns,
      difficulty,
      isProcedural: false,
    };
  }

  const grid = generateProceduralGrid(safeNum, rand);
  const { iceGrid, crates } = buildObstaclesAndIce(
    grid,
    safeNum,
    difficulty,
    exposureMode,
    rand,
  );
  const columns = buildSolvableQueue(
    grid,
    safeNum,
    rand,
    exposureMode,
    difficulty,
    iceGrid,
    crates,
  );
  return {
    levelNumber: safeNum,
    name: `Endless #${safeNum - TEMPLATES.length}`,
    grid,
    iceGrid,
    crates,
    columns,
    difficulty,
    isProcedural: true,
  };
}
