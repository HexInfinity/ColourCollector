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
const CONFLICT_BACKUP_KEY = 'colourcollector_conflict_backup_v1';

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
    const serialized = JSON.stringify(profile);
    localStorage.setItem(STORAGE_KEY, serialized);
    if (isNativeCapacitor()) {
      import('@capacitor/preferences')
        .then(({ Preferences }) => Preferences.set({ key: STORAGE_KEY, value: serialized }))
        .catch(() => {});
    }
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

function isNativeCapacitor(): boolean {
  return (
    typeof window !== 'undefined' &&
    Boolean((window as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.())
  );
}

export function hasMeaningfulProfile(profile: PlayerProfile): boolean {
  if (profile.points > 0 || profile.highestUnlockedLevel > 1 || profile.currentLevel > 1) return true;
  return Object.values(profile.modeProgress).some((m) => m.highestUnlockedLevel > 1 || m.currentLevel > 1);
}

export async function hydrateFromNativePreferences(): Promise<PlayerProfile | null> {
  if (!isNativeCapacitor()) return null;
  try {
    const current = loadProfile();
    if (hasMeaningfulProfile(current)) return null;
    const { Preferences } = await import('@capacitor/preferences');
    const { value } = await Preferences.get({ key: STORAGE_KEY });
    if (!value) return null;
    const migrated = migrateProfile(JSON.parse(value) as Partial<PlayerProfile>);
    if (!hasMeaningfulProfile(migrated)) return null;
    saveProfile(migrated);
    return migrated;
  } catch {
    return null;
  }
}

export function exportProfileJson(): string {
  return JSON.stringify(
    {
      schema: 'colourcollector_backup_v1',
      exportedAt: new Date().toISOString(),
      profile: loadProfile(),
    },
    null,
    2,
  );
}

export function importProfileJson(jsonText: string): { ok: boolean; error?: string; profile?: PlayerProfile } {
  try {
    if (typeof jsonText !== 'string' || jsonText.length > 100 * 1024) {
      return { ok: false, error: 'Backup file exceeds maximum allowable size (100 KB).' };
    }
    if (jsonText.includes('__proto__') || jsonText.includes('constructor') || jsonText.includes('prototype')) {
      return { ok: false, error: 'Invalid backup payload: forbidden property names.' };
    }
    const parsed = JSON.parse(jsonText) as { schema?: string; profile?: Partial<PlayerProfile> } & Partial<PlayerProfile>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Invalid JSON backup format.' };
    }
    const rawProfile = parsed.profile ?? parsed;
    const migrated = migrateProfile(rawProfile);
    saveProfile(migrated);
    return { ok: true, profile: migrated };
  } catch {
    return { ok: false, error: 'Invalid JSON backup file.' };
  }
}

export function saveConflictBackup(profile: PlayerProfile): void {
  try {
    localStorage.setItem(CONFLICT_BACKUP_KEY, JSON.stringify(profile));
  } catch {}
}

export function getConflictBackup(): PlayerProfile | null {
  try {
    const raw = localStorage.getItem(CONFLICT_BACKUP_KEY);
    if (!raw) return null;
    return migrateProfile(JSON.parse(raw) as Partial<PlayerProfile>);
  } catch {
    return null;
  }
}

export function restoreConflictBackup(): PlayerProfile | null {
  const backup = getConflictBackup();
  if (!backup) return null;
  const current = loadProfile();
  saveProfile(backup);
  saveConflictBackup(current);
  return backup;
}

export async function exportBackupSmart(): Promise<{ method: 'share' | 'download' | 'clipboard' | 'manual'; json: string; filename: string }> {
  const json = exportProfileJson();
  const filename = `colourcollector-backup-${new Date().toISOString().slice(0, 10)}.json`;

  if (isNativeCapacitor()) {
    try {
      const [{ Filesystem, Directory, Encoding }, { Share }] = await Promise.all([
        import('@capacitor/filesystem'),
        import('@capacitor/share'),
      ]);
      const writeRes = await Filesystem.writeFile({
        path: filename,
        data: json,
        directory: Directory.Cache,
        encoding: Encoding.UTF8,
      });
      await Share.share({
        title: 'ColourCollector Save Backup',
        text: 'Save backup file for ColourCollector',
        url: writeRes.uri,
        dialogTitle: 'Export Save Backup JSON',
      });
      return { method: 'share', json, filename };
    } catch {}
  }

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([json], filename, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({ title: 'ColourCollector Save Backup', files: [file] });
        return { method: 'share', json, filename };
      }
    } catch {}
  }

  if (!isNativeCapacitor() && typeof document !== 'undefined') {
    try {
      const blob = new Blob([json], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      return { method: 'download', json, filename };
    } catch {}
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(json);
      return { method: 'clipboard', json, filename };
    } catch {}
  }

  return { method: 'manual', json, filename };
}

export function calculateLevelReward(
  levelNumber: number,
  unusedSlots: number,
  difficulty: DifficultyTier = 'standard',
): number {
  const base = 100 + levelNumber * 15 + unusedSlots * 20;
  return Math.round(base * DIFFICULTY_META[difficulty].multiplier);
}
