import type {
  AssistType,
  DifficultyTier,
  EngineId,
  ModeProgress,
  PlayerProfile,
  SkinId,
  SorterTheme,
  SwarmTheme,
} from './types';

const STORAGE_KEY = 'colourcollector_profile_v1';

export const ASSIST_COSTS: Record<AssistType, number> = {
  extraSlot: 120,
  pickAny: 100,
  clearColor: 180,
  shuffle: 80,
};

export const ASSIST_INFO: Record<
  AssistType,
  { label: string; shortDesc: string; cost: number }
> = {
  extraSlot: {
    label: 'Extra Box',
    shortDesc: 'Add an extra waiting socket for this level',
    cost: ASSIST_COSTS.extraSlot,
  },
  pickAny: {
    label: 'Pick Any',
    shortDesc: 'Select any toy unit from anywhere in the queue',
    cost: ASSIST_COSTS.pickAny,
  },
  clearColor: {
    label: 'Clear Colour',
    shortDesc: 'Tap a colour to clear all its remaining blocks',
    cost: ASSIST_COSTS.clearColor,
  },
  shuffle: {
    label: 'Shuffle',
    shortDesc: 'Rearrange toy units in the supply queue',
    cost: ASSIST_COSTS.shuffle,
  },
};

export const DIFFICULTY_META: Record<
  DifficultyTier,
  { label: string; multiplier: number; badge: string; desc: string }
> = {
  relaxed: {
    label: 'Relaxed',
    multiplier: 0.8,
    badge: '0.8×',
    desc: '6 dock sockets, no crates or linked locks',
  },
  standard: {
    label: 'Standard',
    multiplier: 1.0,
    badge: '1.0×',
    desc: '5 dock sockets, linked pairs & numbered crates',
  },
  master: {
    label: 'Master',
    multiplier: 1.5,
    badge: '1.5×',
    desc: '4 dock sockets, crates, linked pairs & frozen tiles',
  },
};

export function engineFromSkin(skin: SkinId): EngineId {
  if (skin === 'ants' || skin === 'nanobots' || skin === 'bees') return 'swarm';
  if (skin === 'nuts' || skin === 'liquid') return 'sorter';
  if (skin === 'loop') return 'loop';
  if (skin === 'conveyor') return 'conveyor';
  return 'balloons';
}

export function skinFromEngine(
  engine: EngineId,
  swarmTheme: SwarmTheme,
  sorterTheme: SorterTheme,
): SkinId {
  if (engine === 'swarm') return swarmTheme;
  if (engine === 'sorter') return sorterTheme;
  return engine;
}

function createDefaultModeProgress(): Record<SkinId, ModeProgress> {
  return {
    ants: { currentLevel: 1, highestUnlockedLevel: 1 },
    nanobots: { currentLevel: 1, highestUnlockedLevel: 1 },
    bees: { currentLevel: 1, highestUnlockedLevel: 1 },
    balloons: { currentLevel: 1, highestUnlockedLevel: 1 },
    nuts: { currentLevel: 1, highestUnlockedLevel: 1 },
    liquid: { currentLevel: 1, highestUnlockedLevel: 1 },
    loop: { currentLevel: 1, highestUnlockedLevel: 1 },
    conveyor: { currentLevel: 1, highestUnlockedLevel: 1 },
  };
}

export function createDefaultProfile(): PlayerProfile {
  return {
    currentLevel: 1,
    highestUnlockedLevel: 1,
    modeProgress: createDefaultModeProgress(),
    points: 0,
    assists: {
      extraSlot: 1,
      pickAny: 1,
      clearColor: 1,
      shuffle: 1,
    },
    muted: false,
    speed2x: false,
    skin: 'ants',
    activeEngine: 'swarm',
    swarmTheme: 'ants',
    sorterTheme: 'nuts',
    difficulty: 'standard',
  };
}

const VALID_SKINS: SkinId[] = [
  'ants',
  'nanobots',
  'bees',
  'balloons',
  'nuts',
  'liquid',
  'loop',
  'conveyor',
];

const VALID_DIFFICULTIES: DifficultyTier[] = ['relaxed', 'standard', 'master'];

export function migrateProfile(rawObj: Partial<PlayerProfile> | null | undefined): PlayerProfile {
  const defaults = createDefaultProfile();
  if (!rawObj) return defaults;

  const defaultModes = createDefaultModeProgress();
  const skin: SkinId = VALID_SKINS.includes(rawObj.skin as SkinId)
    ? (rawObj.skin as SkinId)
    : 'ants';

  const modeProgress = { ...defaultModes };
  if (rawObj.modeProgress) {
    for (const id of VALID_SKINS) {
      const mp = rawObj.modeProgress[id];
      if (mp) {
        modeProgress[id] = {
          currentLevel:
            typeof mp.currentLevel === 'number' && mp.currentLevel >= 1
              ? mp.currentLevel
              : 1,
          highestUnlockedLevel:
            typeof mp.highestUnlockedLevel === 'number' && mp.highestUnlockedLevel >= 1
              ? mp.highestUnlockedLevel
              : 1,
        };
      }
    }
  }

  const swarmTheme: SwarmTheme =
    rawObj.swarmTheme === 'nanobots' || rawObj.swarmTheme === 'bees' || rawObj.swarmTheme === 'ants'
      ? rawObj.swarmTheme
      : skin === 'nanobots' || skin === 'bees'
        ? skin
        : 'ants';

  const sorterTheme: SorterTheme =
    rawObj.sorterTheme === 'liquid' || rawObj.sorterTheme === 'nuts'
      ? rawObj.sorterTheme
      : skin === 'liquid'
        ? 'liquid'
        : 'nuts';

  const activeEngine: EngineId = engineFromSkin(skin);
  const difficulty: DifficultyTier = VALID_DIFFICULTIES.includes(
    rawObj.difficulty as DifficultyTier,
  )
    ? (rawObj.difficulty as DifficultyTier)
    : 'standard';

  return {
    currentLevel: modeProgress[skin].currentLevel,
    highestUnlockedLevel: modeProgress[skin].highestUnlockedLevel,
    modeProgress,
    points: typeof rawObj.points === 'number' && rawObj.points >= 0 ? rawObj.points : 0,
    assists: {
      extraSlot: rawObj.assists?.extraSlot ?? defaults.assists.extraSlot,
      pickAny: rawObj.assists?.pickAny ?? defaults.assists.pickAny,
      clearColor: rawObj.assists?.clearColor ?? defaults.assists.clearColor,
      shuffle: rawObj.assists?.shuffle ?? defaults.assists.shuffle,
    },
    muted: Boolean(rawObj.muted),
    speed2x: Boolean(rawObj.speed2x),
    skin,
    activeEngine,
    swarmTheme,
    sorterTheme,
    difficulty,
  };
}

export function loadProfile(): PlayerProfile {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultProfile();
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    return migrateProfile(parsed);
  } catch {
    return createDefaultProfile();
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function calculateLevelReward(
  levelNumber: number,
  unusedSlots: number,
  difficulty: DifficultyTier = 'standard',
): number {
  const base = 100 + levelNumber * 15 + unusedSlots * 20;
  return Math.round(base * DIFFICULTY_META[difficulty].multiplier);
}
