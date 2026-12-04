import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, PlusSquare, Shuffle, Sparkles } from 'lucide-react';
import { ColourCargoGame } from './components/ColourCargoGame';
import { BackupPrivacyModal } from './components/BackupPrivacyModal';
import { HomeScreen } from './components/HomeScreen';
import { LiquidSortGame } from './components/LiquidSortGame';
import { LoopShooterGame } from './components/LoopShooterGame';
import { NutsBoltsGame } from './components/NutsBoltsGame';
import { SupplyQueue } from './components/SupplyQueue';
import { DockTray } from './components/shared/DockTray';
import { GameShell, type SharedPowerUp } from './components/shared/GameShell';
import {
  applyClearColor,
  applyExtraSlot,
  applyShuffle,
  createGameState,
  getExposureModeForSkin,
  pickBox,
  tickGame,
} from './game/engine';
import { getLevel, HANDCRAFTED_LEVEL_COUNT } from './game/levels';
import {
  ASSIST_COSTS,
  ASSIST_INFO,
  calculateLevelReward,
  engineFromSkin,
  hydrateFromNativePreferences,
  loadProfile,
  saveProfile,
  skinFromEngine,
} from './game/storage';
import { colourDriveSync } from './game/googleDriveSync';
import type {
  AssistType,
  ColorId,
  DifficultyTier,
  EngineId,
  GameState,
  PlayerProfile,
  SkinId,
  SorterTheme,
  SwarmTheme,
} from './game/types';
import { BoardCanvas } from './render/BoardCanvas';
import { sfx } from './render/audio';
import { JuiceController } from './render/juice';
import { AntSwarm3DOverlay } from './render/three/AntSwarm3DOverlay';

const VALID_QUERY_SKINS: SkinId[] = [
  'ants',
  'nanobots',
  'bees',
  'balloons',
  'nuts',
  'liquid',
  'loop',
  'conveyor',
];
const VALID_QUERY_DIFFS: DifficultyTier[] = ['relaxed', 'standard', 'master'];

const SHOWCASE_COLORS: ColorId[] = [
  'red',
  'orange',
  'yellow',
  'green',
  'cyan',
  'blue',
  'purple',
  'pink',
  'brown',
  'peach',
  'dark',
  'white',
];

function buildAntColorShowcaseState(): GameState {
  const rows = 8;
  const cols = SHOWCASE_COLORS.length;
  const grid = Array.from({ length: rows }, () => [...SHOWCASE_COLORS]);
  const iceGrid = grid.map((r) => r.map(() => false));
  return {
    levelNumber: 1,
    levelName: '12-Colour Swarm',
    skin: 'ants',
    difficulty: 'standard',
    exposureMode: 'perimeter',
    grid,
    iceGrid,
    crates: [],
    rows,
    cols,
    totalPixels: rows * cols,
    clearedPixels: 0,
    columns: [
      [{ id: 'q_red', color: 'red', count: 8 }],
      [{ id: 'q_green', color: 'green', count: 8 }],
      [{ id: 'q_cyan', color: 'cyan', count: 8 }],
      [{ id: 'q_dark', color: 'dark', count: 8 }],
    ],
    slots: SHOWCASE_COLORS.map((color, i) => ({
      id: `sc_${i}_${color}`,
      color,
      remaining: rows,
      maxCount: rows,
    })),
    maxSlots: cols,
    extraSlotUsed: true,
    activeMode: 'normal',
    ants: [],
    particles: [],
    poppingCells: [],
    reservedKeys: new Set<string>(),
    status: 'playing',
    dispatchCooldowns: SHOWCASE_COLORS.map(
      (_, i) => (i % 6) * 0.08 + (i >= 6 ? 0.14 : 0),
    ),
    antSpawnSeq: 0,
  };
}

function readInitialDeepLink(): {
  level?: number;
  skin?: SkinId;
  difficulty?: DifficultyTier;
  antShowcase?: boolean;
  stepMode?: boolean;
} {
  if (typeof window === 'undefined') return {};
  const params = new URLSearchParams(window.location.search);
  const rawLevel = Number(params.get('level'));
  const level = Number.isFinite(rawLevel) && rawLevel >= 1 ? Math.floor(rawLevel) : undefined;
  const rawSkin = params.get('skin') as SkinId | null;
  const skin = rawSkin && VALID_QUERY_SKINS.includes(rawSkin) ? rawSkin : undefined;
  const rawDiff = params.get('difficulty') as DifficultyTier | null;
  const difficulty =
    rawDiff && VALID_QUERY_DIFFS.includes(rawDiff) ? rawDiff : undefined;
  const antShowcase = params.get('antShowcase') === '1';
  const stepMode = params.get('stepMode') === '1';
  return { level, skin, difficulty, antShowcase, stepMode };
}

export const App: React.FC = () => {
  const [deepLink] = useState(readInitialDeepLink);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [syncAttention, setSyncAttention] = useState(false);
  const syncTimerRef = useRef<number | null>(null);

  const runBackgroundSync = useCallback(async () => {
    if (!colourDriveSync.isSyncEnabled()) return;
    const res = await colourDriveSync.sync({ silent: true });
    if (res.status === 'downloaded' && res.profile) {
      setProfile(res.profile);
    }
    setSyncAttention(Boolean(colourDriveSync.getPendingConflict() || colourDriveSync.getNeedsReconnect()));
  }, []);

  const scheduleBackgroundSync = useCallback(() => {
    if (!colourDriveSync.isSyncEnabled()) return;
    if (syncTimerRef.current !== null) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      syncTimerRef.current = null;
      void runBackgroundSync();
    }, 800);
  }, [runBackgroundSync]);

  useEffect(() => {
    let active = true;
    void Promise.all([hydrateFromNativePreferences(), colourDriveSync.init()]).then(([restored]) => {
      if (!active) return;
      if (restored) {
        setProfile(restored);
      }
      if (colourDriveSync.isSyncEnabled()) {
        void runBackgroundSync();
      }
    });

    const onVisibilityChange = () => {
      if (document.visibilityState === 'visible' && colourDriveSync.isSyncEnabled()) {
        void runBackgroundSync();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVisibilityChange);
      if (syncTimerRef.current !== null) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, [runBackgroundSync]);

  const [profile, setProfile] = useState<PlayerProfile>(() => {
    const loaded = loadProfile();
    sfx.muted = loaded.muted;
    if (!deepLink.level && !deepLink.antShowcase) return loaded;

    const targetSkin: SkinId = deepLink.antShowcase ? 'ants' : (deepLink.skin ?? loaded.skin);
    const targetLevel = deepLink.level ?? 1;
    const targetDiff = deepLink.difficulty ?? loaded.difficulty;
    const prevMode = loaded.modeProgress[targetSkin];
    return {
      ...loaded,
      currentLevel: targetLevel,
      highestUnlockedLevel: Math.max(prevMode.highestUnlockedLevel, targetLevel),
      skin: targetSkin,
      activeEngine: engineFromSkin(targetSkin),
      swarmTheme:
        targetSkin === 'nanobots' || targetSkin === 'bees' || targetSkin === 'ants'
          ? targetSkin
          : loaded.swarmTheme,
      sorterTheme:
        targetSkin === 'liquid' || targetSkin === 'nuts'
          ? targetSkin
          : loaded.sorterTheme,
      difficulty: targetDiff,
      modeProgress: {
        ...loaded.modeProgress,
        [targetSkin]: {
          currentLevel: targetLevel,
          highestUnlockedLevel: Math.max(prevMode.highestUnlockedLevel, targetLevel),
        },
      },
    };
  });

  const juiceRef = useRef<JuiceController>(new JuiceController());
  const prevBlockedRef = useRef<string>('');

  const stateRef = useRef<GameState>(
    deepLink.antShowcase
      ? buildAntColorShowcaseState()
      : createGameState(
          getLevel(
            profile.modeProgress[profile.skin].currentLevel,
            getExposureModeForSkin(profile.skin),
            profile.skin,
            profile.difficulty,
          ),
          profile.skin,
          profile.difficulty,
        ),
  );
  const [simNow, setSimNow] = useState(1000);
  const [, setVersion] = useState(0);
  const [screen, setScreen] = useState<'home' | 'game'>(() =>
    deepLink.level || deepLink.antShowcase ? 'game' : 'home',
  );
  const [lastReward, setLastReward] = useState<number | null>(null);
  const [showLevels, setShowLevels] = useState(false);

  const forceRender = useCallback(() => setVersion((v) => v + 1), []);

  const updateProfile = useCallback(
    (updater: (prev: PlayerProfile) => PlayerProfile) => {
      setProfile((prev) => {
        const next = updater(prev);
        saveProfile(next);
        return next;
      });
      scheduleBackgroundSync();
    },
    [scheduleBackgroundSync],
  );

  const startLevel = useCallback(
    (levelNum: number, overrideSkin?: SkinId, overrideDifficulty?: DifficultyTier) => {
      const targetSkin = overrideSkin ?? profile.skin;
      const targetDiff = overrideDifficulty ?? profile.difficulty;
      const exposureMode = getExposureModeForSkin(targetSkin);

      juiceRef.current.reset();
      prevBlockedRef.current = '';

      stateRef.current = createGameState(
        getLevel(levelNum, exposureMode, targetSkin, targetDiff),
        targetSkin,
        targetDiff,
      );
      setLastReward(null);
      setShowLevels(false);
      updateProfile((p) => {
        const prevMode = p.modeProgress[targetSkin];
        return {
          ...p,
          currentLevel: levelNum,
          highestUnlockedLevel: Math.max(prevMode.highestUnlockedLevel, levelNum),
          skin: targetSkin,
          difficulty: targetDiff,
          modeProgress: {
            ...p.modeProgress,
            [targetSkin]: {
              currentLevel: levelNum,
              highestUnlockedLevel: Math.max(prevMode.highestUnlockedLevel, levelNum),
            },
          },
        };
      });
      forceRender();
    },
    [forceRender, profile.difficulty, profile.skin, updateProfile],
  );

  // Main simulation loop (runs for Colony Swarm & Balloon Pop)
  const isPixelCollectorMode =
    profile.skin === 'ants' ||
    profile.skin === 'nanobots' ||
    profile.skin === 'bees' ||
    profile.skin === 'balloons';

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiSyncAccum = 0;

    const loop = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      if (screen === 'game' && isPixelCollectorMode && !deepLink.stepMode) {
        const state = stateRef.current;
        const frozen = juiceRef.current.update(dt);

        if (!frozen) {
          const queueEmpty = state.columns.every((col) => col.length === 0);
          const events = tickGame(state, dt, queueEmpty ? 8 : profile.speed2x ? 2 : 1);

          if (events.collected > 0) {
            if (state.skin === 'balloons') {
              sfx.playBalloonPop();
            } else {
              sfx.playPop();
            }
          }
          if (events.iceCracked > 0) {
            sfx.playIceCrack();
            juiceRef.current.addTrauma(0.18);
          }
          if (events.crateBroken > 0) {
            sfx.playCrateBreak();
            juiceRef.current.triggerHitstop(0.04);
            juiceRef.current.addTrauma(0.45);
            for (const brk of events.crateBreaks) {
              juiceRef.current.spawnShockwave(brk.col + 0.5, brk.row + 0.5, '#fde047', 3.2);
            }
          }
          if (events.slotCleared) {
            sfx.playSlotClear();
            juiceRef.current.addTrauma(0.22);
          }

          const blockedIds = state.slots
            .filter((s) => s?.isBlocked)
            .map((s) => s!.id);
          const blockedSig = blockedIds.join('|');
          if (blockedSig !== prevBlockedRef.current) {
            const newlyBlocked = blockedIds.some((id) => !prevBlockedRef.current.includes(id));
            if (newlyBlocked) {
              sfx.playBlocked();
            }
            prevBlockedRef.current = blockedSig;
          }

          if (events.won) {
            sfx.playWin();
            const unused = state.slots.filter((s) => s === null).length;
            const reward = calculateLevelReward(state.levelNumber, unused, state.difficulty);
            setLastReward(reward);
            updateProfile((p) => {
              const curSkin = state.skin;
              const prevMode = p.modeProgress[curSkin];
              const nextUnlocked = Math.max(prevMode.highestUnlockedLevel, state.levelNumber + 1);
              return {
                ...p,
                points: p.points + reward,
                highestUnlockedLevel: nextUnlocked,
                modeProgress: {
                  ...p.modeProgress,
                  [curSkin]: {
                    ...prevMode,
                    highestUnlockedLevel: nextUnlocked,
                  },
                },
              };
            });
          }
          if (events.jammed) {
            sfx.playJam();
          }

          uiSyncAccum += dt;
          if (
            events.collected > 0 ||
            events.iceCracked > 0 ||
            events.crateBroken > 0 ||
            events.slotCleared ||
            events.won ||
            events.jammed ||
            uiSyncAccum >= 0.08
          ) {
            uiSyncAccum = 0;
            forceRender();
          }
        }
      }

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(rafId);
  }, [deepLink.stepMode, forceRender, isPixelCollectorMode, profile.speed2x, screen, updateProfile]);

  const handleStepSim = useCallback(() => {
    const state = stateRef.current;
    juiceRef.current.update(1 / 24);
    const events = tickGame(state, 1 / 24, 1);
    if (events.slotCleared) {
      juiceRef.current.addTrauma(0.22);
    }
    setSimNow((n) => n + 1000 / 24);
    forceRender();
  }, [forceRender]);

  const consumeAssistCost = useCallback(
    (type: AssistType): boolean => {
      if (profile.assists[type] > 0) {
        updateProfile((p) => ({
          ...p,
          assists: { ...p.assists, [type]: p.assists[type] - 1 },
        }));
        return true;
      }
      const cost = ASSIST_COSTS[type];
      if (profile.points >= cost) {
        updateProfile((p) => ({ ...p, points: p.points - cost }));
        return true;
      }
      return false;
    },
    [profile.assists, profile.points, updateProfile],
  );

  const handlePickBox = (colIndex: number, rowIndex: number) => {
    const state = stateRef.current;
    const wasPickAny = state.activeMode === 'pickAny';
    if (pickBox(state, colIndex, rowIndex)) {
      if (wasPickAny) {
        consumeAssistCost('pickAny');
        sfx.playAssist();
      } else {
        sfx.playSelect();
      }

      const blockedIds = state.slots
        .filter((s) => s?.isBlocked)
        .map((s) => s!.id);
      const blockedSig = blockedIds.join('|');
      if (blockedIds.some((id) => !prevBlockedRef.current.includes(id))) {
        sfx.playBlocked();
      }
      prevBlockedRef.current = blockedSig;

      forceRender();
    }
  };

  const handleSelectColor = (color: ColorId) => {
    const state = stateRef.current;
    if (state.activeMode !== 'clearColor') return;
    if (!consumeAssistCost('clearColor')) {
      state.activeMode = 'normal';
      forceRender();
      return;
    }
    applyClearColor(state, color);
    sfx.playAssist();
    juiceRef.current.addTrauma(0.28);
    if (state.status === 'won') {
      sfx.playWin();
      const unused = state.slots.filter((s) => s === null).length;
      const reward = calculateLevelReward(state.levelNumber, unused, state.difficulty);
      setLastReward(reward);
      updateProfile((p) => {
        const curSkin = state.skin;
        const prevMode = p.modeProgress[curSkin];
        const nextUnlocked = Math.max(prevMode.highestUnlockedLevel, state.levelNumber + 1);
        return {
          ...p,
          points: p.points + reward,
          highestUnlockedLevel: nextUnlocked,
          modeProgress: {
            ...p.modeProgress,
            [curSkin]: {
              ...prevMode,
              highestUnlockedLevel: nextUnlocked,
            },
          },
        };
      });
    }
    forceRender();
  };

  const handleUseAssist = (type: AssistType) => {
    const state = stateRef.current;

    if (type === 'pickAny') {
      if (state.activeMode === 'pickAny') {
        state.activeMode = 'normal';
        forceRender();
        return;
      }
      if (profile.assists.pickAny <= 0 && profile.points < ASSIST_COSTS.pickAny) return;
      state.activeMode = 'pickAny';
      forceRender();
      return;
    }

    if (type === 'clearColor') {
      if (state.activeMode === 'clearColor') {
        state.activeMode = 'normal';
        forceRender();
        return;
      }
      if (profile.assists.clearColor <= 0 && profile.points < ASSIST_COSTS.clearColor) return;
      state.activeMode = 'clearColor';
      forceRender();
      return;
    }

    if (type === 'extraSlot') {
      if (state.extraSlotUsed) return;
      if (!consumeAssistCost('extraSlot')) return;
      applyExtraSlot(state);
      sfx.playAssist();
      forceRender();
      return;
    }

    if (type === 'shuffle') {
      if (!consumeAssistCost('shuffle')) return;
      if (applyShuffle(state)) {
        sfx.playAssist();
        forceRender();
      }
    }
  };

  const awardModeWin = useCallback(
    (skin: SkinId, levelNum: number, reward: number) => {
      updateProfile((p) => {
        const prev = p.modeProgress[skin];
        const nextUnlocked = Math.max(prev.highestUnlockedLevel, levelNum + 1);
        return {
          ...p,
          points: p.points + reward,
          highestUnlockedLevel: nextUnlocked,
          modeProgress: {
            ...p.modeProgress,
            [skin]: {
              ...prev,
              highestUnlockedLevel: nextUnlocked,
            },
          },
        };
      });
    },
    [updateProfile],
  );

  const setModeLevel = useCallback(
    (skin: SkinId, levelNum: number) => {
      updateProfile((p) => {
        const prev = p.modeProgress[skin];
        return {
          ...p,
          currentLevel: levelNum,
          modeProgress: {
            ...p.modeProgress,
            [skin]: {
              currentLevel: levelNum,
              highestUnlockedLevel: Math.max(prev.highestUnlockedLevel, levelNum),
            },
          },
        };
      });
    },
    [updateProfile],
  );

  const handleToggleMute = useCallback(() => {
    const nextMuted = !profile.muted;
    sfx.muted = nextMuted;
    updateProfile((p) => ({ ...p, muted: nextMuted }));
  }, [profile.muted, updateProfile]);

  const state = stateRef.current;

  if (screen === 'home') {
    return (
      <div className="app-shell">
        <div className="game-frame">
          <HomeScreen
            activeEngine={profile.activeEngine}
            swarmTheme={profile.swarmTheme}
            sorterTheme={profile.sorterTheme}
            difficulty={profile.difficulty}
            modeProgress={profile.modeProgress}
            points={profile.points}
            muted={profile.muted}
            onSelectEngine={(engine: EngineId) => {
              sfx.playSelect();
              updateProfile((p) => ({
                ...p,
                activeEngine: engine,
                skin: skinFromEngine(engine, p.swarmTheme, p.sorterTheme),
              }));
            }}
            onSelectSwarmTheme={(theme: SwarmTheme) => {
              sfx.playSelect();
              updateProfile((p) => ({
                ...p,
                activeEngine: 'swarm',
                swarmTheme: theme,
                skin: theme,
              }));
            }}
            onSelectSorterTheme={(theme: SorterTheme) => {
              sfx.playSelect();
              updateProfile((p) => ({
                ...p,
                activeEngine: 'sorter',
                sorterTheme: theme,
                skin: theme,
              }));
            }}
            onSelectDifficulty={(tier: DifficultyTier) => {
              sfx.playSelect();
              updateProfile((p) => ({ ...p, difficulty: tier }));
            }}
            onPlay={() => {
              sfx.playSelect();
              const resolvedSkin = skinFromEngine(
                profile.activeEngine,
                profile.swarmTheme,
                profile.sorterTheme,
              );
              if (
                resolvedSkin === 'ants' ||
                resolvedSkin === 'nanobots' ||
                resolvedSkin === 'bees' ||
                resolvedSkin === 'balloons'
              ) {
                startLevel(
                  profile.modeProgress[resolvedSkin]?.currentLevel ?? 1,
                  resolvedSkin,
                  profile.difficulty,
                );
              }
              setScreen('game');
            }}
            onToggleMute={handleToggleMute}
            syncAttention={syncAttention}
            onOpenBackup={() => setShowBackupModal(true)}
          />
          {showBackupModal && (
            <BackupPrivacyModal
              onProfileRestored={(restored) => {
                setProfile(restored);
                setSyncAttention(Boolean(colourDriveSync.getPendingConflict() || colourDriveSync.getNeedsReconnect()));
              }}
              onClose={() => {
                setShowBackupModal(false);
                setSyncAttention(Boolean(colourDriveSync.getPendingConflict() || colourDriveSync.getNeedsReconnect()));
              }}
            />
          )}
        </div>
      </div>
    );
  }

  if (profile.skin === 'nuts') {
    const mp = profile.modeProgress.nuts;
    return (
      <div className="app-shell">
        <div className="game-frame">
          <NutsBoltsGame
            levelNumber={mp.currentLevel}
            difficulty={profile.difficulty}
            highestUnlocked={mp.highestUnlockedLevel}
            points={profile.points}
            muted={profile.muted}
            extraFreeCount={profile.assists.extraSlot}
            onGoHome={() => setScreen('home')}
            onToggleMute={handleToggleMute}
            onSpendExtra={() => consumeAssistCost('extraSlot')}
            onWin={(reward) => awardModeWin('nuts', mp.currentLevel, reward)}
            onSelectLevel={(lvl) => setModeLevel('nuts', lvl)}
          />
        </div>
      </div>
    );
  }

  if (profile.skin === 'liquid') {
    const mp = profile.modeProgress.liquid;
    return (
      <div className="app-shell">
        <div className="game-frame">
          <LiquidSortGame
            levelNumber={mp.currentLevel}
            difficulty={profile.difficulty}
            highestUnlocked={mp.highestUnlockedLevel}
            points={profile.points}
            muted={profile.muted}
            extraFreeCount={profile.assists.extraSlot}
            onGoHome={() => setScreen('home')}
            onToggleMute={handleToggleMute}
            onSpendExtra={() => consumeAssistCost('extraSlot')}
            onWin={(reward) => awardModeWin('liquid', mp.currentLevel, reward)}
            onSelectLevel={(lvl) => setModeLevel('liquid', lvl)}
          />
        </div>
      </div>
    );
  }

  if (profile.skin === 'loop') {
    const mp = profile.modeProgress.loop;
    return (
      <div className="app-shell">
        <div className="game-frame">
          <LoopShooterGame
            levelNumber={mp.currentLevel}
            difficulty={profile.difficulty}
            highestUnlocked={mp.highestUnlockedLevel}
            points={profile.points}
            speed2x={profile.speed2x}
            muted={profile.muted}
            assists={profile.assists}
            onGoHome={() => setScreen('home')}
            onToggleSpeed={() => updateProfile((p) => ({ ...p, speed2x: !p.speed2x }))}
            onToggleMute={handleToggleMute}
            onConsumeAssist={consumeAssistCost}
            onWin={(reward) => awardModeWin('loop', mp.currentLevel, reward)}
            onSelectLevel={(lvl) => setModeLevel('loop', lvl)}
          />
        </div>
      </div>
    );
  }

  if (profile.skin === 'conveyor') {
    const mp = profile.modeProgress.conveyor;
    return (
      <div className="app-shell">
        <div className="game-frame">
          <ColourCargoGame
            levelNumber={mp.currentLevel}
            difficulty={profile.difficulty}
            highestUnlocked={mp.highestUnlockedLevel}
            points={profile.points}
            speed2x={profile.speed2x}
            muted={profile.muted}
            assists={profile.assists}
            onGoHome={() => setScreen('home')}
            onToggleSpeed={() => updateProfile((p) => ({ ...p, speed2x: !p.speed2x }))}
            onToggleMute={handleToggleMute}
            onConsumeAssist={consumeAssistCost}
            onWin={(reward) => awardModeWin('conveyor', mp.currentLevel, reward)}
            onSelectLevel={(lvl) => setModeLevel('conveyor', lvl)}
          />
        </div>
      </div>
    );
  }

  const powerUps: SharedPowerUp[] = [
    {
      type: 'extraSlot',
      icon: <PlusSquare size={26} strokeWidth={2.4} color="#22c55e" />,
      label: ASSIST_INFO.extraSlot.label,
      count: profile.assists.extraSlot,
      cost: ASSIST_COSTS.extraSlot,
      disabled:
        state.extraSlotUsed ||
        (profile.assists.extraSlot <= 0 && profile.points < ASSIST_COSTS.extraSlot),
      onClick: () => handleUseAssist('extraSlot'),
    },
    {
      type: 'pickAny',
      icon: <Crosshair size={26} strokeWidth={2.4} color="#0284c7" />,
      label: ASSIST_INFO.pickAny.label,
      count: profile.assists.pickAny,
      cost: ASSIST_COSTS.pickAny,
      active: state.activeMode === 'pickAny',
      disabled:
        state.activeMode !== 'pickAny' &&
        profile.assists.pickAny <= 0 &&
        profile.points < ASSIST_COSTS.pickAny,
      onClick: () => handleUseAssist('pickAny'),
    },
    {
      type: 'clearColor',
      icon: <Sparkles size={26} strokeWidth={2.4} color="#ec4899" />,
      label: ASSIST_INFO.clearColor.label,
      count: profile.assists.clearColor,
      cost: ASSIST_COSTS.clearColor,
      active: state.activeMode === 'clearColor',
      disabled:
        state.activeMode !== 'clearColor' &&
        profile.assists.clearColor <= 0 &&
        profile.points < ASSIST_COSTS.clearColor,
      onClick: () => handleUseAssist('clearColor'),
    },
    {
      type: 'shuffle',
      icon: <Shuffle size={26} strokeWidth={2.4} color="#8b5cf6" />,
      label: ASSIST_INFO.shuffle.label,
      count: profile.assists.shuffle,
      cost: ASSIST_COSTS.shuffle,
      disabled: profile.assists.shuffle <= 0 && profile.points < ASSIST_COSTS.shuffle,
      onClick: () => handleUseAssist('shuffle'),
    },
  ];

  const bannerText =
    state.activeMode === 'pickAny'
      ? 'Pick Any: Tap any dispenser in the queue!'
      : state.activeMode === 'clearColor'
        ? 'Clear Colour: Tap any colour on the board, dock, or queue!'
        : null;

  const skinUnlocked =
    profile.modeProgress[state.skin]?.highestUnlockedLevel ?? profile.highestUnlockedLevel;

  return (
    <div className="app-shell">
      <div className="game-frame">
        <GameShell
          levelNumber={state.levelNumber}
          levelName={state.levelName}
          difficulty={state.difficulty}
          clearedCount={state.clearedPixels}
          totalCount={state.totalPixels}
          points={profile.points}
          speed2x={profile.speed2x}
          muted={profile.muted}
          status={state.status}
          lastReward={lastReward}
          bannerText={bannerText}
          onCancelBanner={() => {
            state.activeMode = 'normal';
            forceRender();
          }}
          onGoHome={() => setScreen('home')}
          onRestart={() => startLevel(state.levelNumber)}
          onToggleSpeed={() => updateProfile((p) => ({ ...p, speed2x: !p.speed2x }))}
          onToggleMute={handleToggleMute}
          powerUps={powerUps}
          showLevels={showLevels}
          highestUnlocked={skinUnlocked}
          maxLevelGridCount={HANDCRAFTED_LEVEL_COUNT}
          onOpenLevels={() => setShowLevels(true)}
          onCloseLevels={() => setShowLevels(false)}
          onSelectLevel={(num) => startLevel(num)}
          onNextLevel={() => startLevel(state.levelNumber + 1)}
          extraSlotUsed={state.extraSlotUsed}
          assists={profile.assists}
          onRescueExtraSlot={() => handleUseAssist('extraSlot')}
          onRescueClearColor={() => {
            state.status = 'playing';
            handleUseAssist('clearColor');
          }}
        >
          <main className="board-stage">
            <div style={{ position: 'relative', width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <BoardCanvas
                gameState={state}
                juice={juiceRef.current}
                nowOverride={deepLink.stepMode ? simNow : undefined}
                onSelectColorFromBoard={handleSelectColor}
              />
              {(state.skin === 'ants' || state.skin === 'bees' || state.skin === 'balloons') && (
                <AntSwarm3DOverlay
                  gameState={state}
                  juice={juiceRef.current}
                  nowOverride={deepLink.stepMode ? simNow : undefined}
                />
              )}
            </div>
          </main>

          <section className="controls-stage">
            <DockTray
              slots={state.slots}
              variant={state.skin}
              clearColorMode={state.activeMode === 'clearColor'}
              onSelectColorFromSlot={handleSelectColor}
            />
            <SupplyQueue
              gameState={state}
              onPickBox={handlePickBox}
              onSelectColorFromQueue={handleSelectColor}
            />
          </section>
          {deepLink.stepMode && (
            <button
              type="button"
              aria-label="Advance sim frame"
              onClick={handleStepSim}
              style={{
                position: 'fixed',
                right: 0,
                bottom: 0,
                width: '10px',
                height: '10px',
                padding: 0,
                border: 'none',
                background: 'transparent',
                opacity: 0,
                zIndex: 9999,
              }}
            />
          )}
        </GameShell>
      </div>
    </div>
  );
};
