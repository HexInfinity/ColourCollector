export type ColorId =
  | 'red'
  | 'orange'
  | 'yellow'
  | 'green'
  | 'cyan'
  | 'blue'
  | 'purple'
  | 'pink'
  | 'brown'
  | 'peach'
  | 'dark'
  | 'white';

export interface PaletteColor {
  id: ColorId;
  name: string;
  fill: string;
  shade: string;
  highlight: string;
  text: string;
}

export type Grid = (ColorId | null)[][];

export interface CrateBlocker {
  id: string;
  row: number;
  col: number;
  hp: number;
  maxHp: number;
}

export interface QueueBox {
  id: string;
  color: ColorId;
  count: number;
  linkedGroupId?: string;
}

/** 4-column supply queue: columns[colIndex][0] is the topmost selectable box. */
export type SupplyColumns = [QueueBox[], QueueBox[], QueueBox[], QueueBox[]];

export interface SlotBox {
  id: string;
  color: ColorId;
  remaining: number;
  maxCount: number;
  linkedGroupId?: string;
  /** True when remaining > 0, no outbound collectors are in flight, and 0 targets are exposed */
  isBlocked?: boolean;
}

export interface PathPoint {
  x: number;
  y: number;
}

export interface PoppingCell {
  row: number;
  col: number;
  color: ColorId;
  life: number;
  maxLife: number;
}

export interface AntAgent {
  id: string;
  color: ColorId;
  slotIndex: number;
  targetRow: number;
  targetCol: number;
  phase: 'to_target' | 'collecting' | 'returning';
  progress: number; // 0 -> 1
  tripDuration: number; // seconds, normalized by path length
  path: PathPoint[];
  lateralOffset: number;
}

export interface PopParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  size: number;
  life: number;
  maxLife: number;
}

export type AssistType = 'extraSlot' | 'pickAny' | 'clearColor' | 'shuffle';

export type EngineId = 'swarm' | 'balloons' | 'sorter' | 'loop' | 'conveyor';

export type SwarmTheme = 'ants' | 'nanobots' | 'bees';

export type SorterTheme = 'nuts' | 'liquid';

export type DifficultyTier = 'relaxed' | 'standard' | 'master';

export type SkinId =
  | 'ants'
  | 'nanobots'
  | 'bees'
  | 'balloons'
  | 'nuts'
  | 'liquid'
  | 'loop'
  | 'conveyor';

export type ExposureMode = 'perimeter' | 'perimeter8' | 'frontOnly';

export type GameStatus = 'playing' | 'won' | 'jammed';

export interface LevelDefinition {
  levelNumber: number;
  name: string;
  grid: Grid;
  iceGrid?: boolean[][];
  crates?: CrateBlocker[];
  streamGrid?: boolean[][];
  conduit?: { row: number; col: number } | null;
  columns: SupplyColumns;
  difficulty?: DifficultyTier;
  isProcedural?: boolean;
}

export interface GameState {
  levelNumber: number;
  levelName: string;
  skin: SkinId;
  difficulty: DifficultyTier;
  exposureMode: ExposureMode;
  grid: Grid;
  iceGrid: boolean[][];
  crates: CrateBlocker[];
  streamGrid?: boolean[][];
  conduit?: { row: number; col: number } | null;
  streamUnlocked?: boolean;
  rows: number;
  cols: number;
  totalPixels: number;
  clearedPixels: number;
  columns: SupplyColumns;
  slots: (SlotBox | null)[];
  maxSlots: number;
  extraSlotUsed: boolean;
  activeMode: 'normal' | 'pickAny' | 'clearColor';
  ants: AntAgent[];
  particles: PopParticle[];
  poppingCells: PoppingCell[];
  /** Cells currently reserved by an ant marching toward them */
  reservedKeys: Set<string>;
  status: GameStatus;
  dispatchCooldowns: number[];
  antSpawnSeq: number;
}

export interface ModeProgress {
  currentLevel: number;
  highestUnlockedLevel: number;
}

export interface PlayerProfile {
  currentLevel: number;
  highestUnlockedLevel: number;
  modeProgress: Record<SkinId, ModeProgress>;
  points: number;
  assists: Record<AssistType, number>;
  muted: boolean;
  speed2x: boolean;
  skin: SkinId;
  activeEngine: EngineId;
  swarmTheme: SwarmTheme;
  sorterTheme: SorterTheme;
  difficulty: DifficultyTier;
}
