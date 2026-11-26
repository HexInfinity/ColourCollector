import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, Plus, Undo2 } from 'lucide-react';
import {
  addExtraSortContainer,
  applySortMove,
  canMoveSort,
  createSortLevel,
  findSortHint,
  isContainerSolved,
  undoSortMove,
  type SortContainer,
  type SortGameState,
} from '../game/sortEngine';
import { calculateLevelReward } from '../game/storage';
import type { ColorId, DifficultyTier } from '../game/types';
import { sfx } from '../render/audio';
import { NutsBoltsStage3D } from '../render/three/NutsBoltsStage3D';
import { GameShell, type SharedPowerUp } from './shared/GameShell';

interface NutsBoltsGameProps {
  levelNumber: number;
  difficulty: DifficultyTier;
  points: number;
  muted: boolean;
  extraFreeCount: number;
  onGoHome: () => void;
  onToggleMute: () => void;
  onSpendExtra: () => boolean;
  onWin: (reward: number) => void;
  onSelectLevel: (level: number) => void;
  highestUnlocked: number;
}

const EXTRA_COST = 100;

const SHOWCASE_COLORS: ColorId[] = [
  'red',
  'yellow',
  'green',
  'blue',
  'cyan',
  'pink',
  'peach',
  'orange',
  'purple',
  'brown',
];

function buildPaletteShowcaseContainers(): SortContainer[] {
  const list: SortContainer[] = SHOWCASE_COLORS.map((color, bi) => ({
    id: `pal_${color}`,
    capacity: 4,
    items: Array.from({ length: 4 }, (_, si) => ({
      id: `pal_${color}_${si}_${bi}`,
      color,
    })),
  }));
  list.push({
    id: 'pal_mystery',
    capacity: 4,
    items: [
      { id: 'pal_mys_0', color: 'blue', mystery: true },
      { id: 'pal_mys_1', color: 'green', mystery: true },
      { id: 'pal_mys_2', color: 'yellow', mystery: true },
      { id: 'pal_mys_3', color: 'cyan', mystery: false },
    ],
  });
  list.push({
    id: 'pal_locked_stub',
    capacity: 4,
    items: [],
    locked: true,
    unlockColor: 'red',
  });
  return list;
}

export const NutsBoltsGame: React.FC<NutsBoltsGameProps> = ({
  levelNumber,
  difficulty,
  points,
  muted,
  extraFreeCount,
  onGoHome,
  onToggleMute,
  onSpendExtra,
  onWin,
  onSelectLevel,
  highestUnlocked,
}) => {
  const isPalettePreview = useMemo(() => {
    if (typeof window === 'undefined') return false;
    return new URLSearchParams(window.location.search).get('palettePreview') === '1';
  }, []);

  const [game, setGame] = useState<SortGameState>(() =>
    createSortLevel(levelNumber, 'nuts', difficulty),
  );
  const lastConfigRef = useRef(`${levelNumber}_${difficulty}`);
  const [sessionKey, setSessionKey] = useState(0);
  const [hint, setHint] = useState<{ fromIdx: number; toIdx: number } | null>(null);
  const [fastSpeed, setFastSpeed] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [showWinModal, setShowWinModal] = useState(false);
  const [lastReward, setLastReward] = useState<number | null>(null);
  const winTimerRef = useRef<number | null>(null);

  const clearPendingWin = () => {
    if (winTimerRef.current !== null) {
      window.clearTimeout(winTimerRef.current);
      winTimerRef.current = null;
    }
  };

  useEffect(() => {
    return () => clearPendingWin();
  }, []);

  useEffect(() => {
    const key = `${levelNumber}_${difficulty}`;
    if (lastConfigRef.current !== key) {
      lastConfigRef.current = key;
      clearPendingWin();
      setGame(createSortLevel(levelNumber, 'nuts', difficulty));
      setSessionKey((k) => k + 1);
      setHint(null);
      setShowWinModal(false);
      setLastReward(null);
    }
  }, [difficulty, levelNumber]);

  const resetToLevel = (lvl: number) => {
    lastConfigRef.current = `${lvl}_${difficulty}`;
    clearPendingWin();
    setGame(createSortLevel(lvl, 'nuts', difficulty));
    setSessionKey((k) => k + 1);
    setHint(null);
    setShowWinModal(false);
    setLastReward(null);
    setShowLevels(false);
  };

  const handleBoltClick = (idx: number) => {
    if (isPalettePreview || game.status !== 'playing') return;
    setHint(null);

    if (game.containers[idx]?.locked) {
      sfx.playBlocked();
      return;
    }

    if (game.selectedIdx === null) {
      if (game.containers[idx].items.length === 0) return;
      sfx.playSelect();
      setGame({ ...game, selectedIdx: idx });
      return;
    }

    if (game.selectedIdx === idx) {
      setGame({ ...game, selectedIdx: null });
      return;
    }

    const next: SortGameState = {
      ...game,
      containers: game.containers.map((c) => ({ ...c, items: [...c.items] })),
      history: [...game.history],
    };

    if (canMoveSort(next, game.selectedIdx, idx)) {
      const res = applySortMove(next, game.selectedIdx, idx);
      sfx.playNutClink();
      if (res?.unlockedBuffer) {
        sfx.playSlotClear();
      }

      if (next.status === 'won') {
        clearPendingWin();
        const emptyCount = next.containers.filter((c) => c.items.length === 0).length;
        const reward = calculateLevelReward(next.levelNumber, emptyCount, next.difficulty);
        const extraNuts = Math.max(0, (res?.movedCount ?? 1) - 1);
        const baseWaitMs = 660 + extraNuts * 350;
        const waitMs = fastSpeed ? Math.round(baseWaitMs / 1.85) : baseWaitMs;
        winTimerRef.current = window.setTimeout(() => {
          winTimerRef.current = null;
          sfx.playWin();
          setLastReward(reward);
          setShowWinModal(true);
          onWin(reward);
        }, waitMs);
      }
      setGame(next);
    } else if (game.containers[idx].items.length > 0) {
      sfx.playSelect();
      setGame({ ...game, selectedIdx: idx });
    } else {
      sfx.playBlocked();
      setGame({ ...game, selectedIdx: null });
    }
  };

  const handleUndo = () => {
    if (isPalettePreview || game.status !== 'playing') return;
    const next: SortGameState = {
      ...game,
      containers: game.containers.map((c) => ({ ...c, items: [...c.items] })),
      history: [...game.history],
    };
    if (undoSortMove(next)) {
      sfx.playSelect();
      setHint(null);
      setGame(next);
    }
  };

  const handleHint = () => {
    if (isPalettePreview || game.status !== 'playing') return;
    const found = findSortHint(game);
    if (found) {
      sfx.playAssist();
      setHint(found);
      setGame({ ...game, selectedIdx: found.fromIdx });
    } else {
      sfx.playBlocked();
    }
  };

  const extraDisabled =
    isPalettePreview ||
    game.status !== 'playing' ||
    game.extraAdded ||
    (extraFreeCount <= 0 && points < EXTRA_COST);

  const handleExtraBolt = () => {
    if (extraDisabled) {
      sfx.playBlocked();
      return;
    }
    if (!onSpendExtra()) return;
    const next: SortGameState = { ...game, containers: [...game.containers] };
    if (addExtraSortContainer(next)) {
      sfx.playAssist();
      setGame(next);
    }
  };

  const displayContainers = useMemo(
    () => (isPalettePreview ? buildPaletteShowcaseContainers() : game.containers),
    [game.containers, isPalettePreview],
  );

  const solvedCount = displayContainers.filter(
    (c) => !c.locked && c.items.length === c.capacity && isContainerSolved(c),
  ).length;
  const totalColorTargets = Math.max(
    1,
    displayContainers.filter(
      (c) => !c.id.startsWith('sc_empty') && !c.id.startsWith('sc_extra'),
    ).length,
  );

  const undoDisabled =
    isPalettePreview ||
    game.status !== 'playing' ||
    game.history.length === 0 ||
    (game.undosRemaining !== null && game.undosRemaining <= 0);

  const powerUps: SharedPowerUp[] = [
    {
      type: 'undo',
      icon: <Undo2 size={24} strokeWidth={2.5} color="#475569" />,
      label: 'Undo Move',
      count: game.undosRemaining ?? 1,
      countText: game.undosRemaining === null ? '∞' : String(game.undosRemaining),
      cost: 0,
      disabled: undoDisabled,
      onClick: handleUndo,
    },
    {
      type: 'extra',
      icon: <Plus size={26} strokeWidth={2.7} color="#16a34a" />,
      label: 'Extra Bolt',
      count: extraFreeCount,
      cost: EXTRA_COST,
      disabled: extraDisabled,
      onClick: handleExtraBolt,
    },
    {
      type: 'hint',
      icon: <Lightbulb size={25} strokeWidth={2.5} color="#ca8a04" />,
      label: 'Hint Move',
      count: 1,
      countText: 'Hint',
      cost: 0,
      onClick: handleHint,
    },
  ];

  return (
    <GameShell
      levelNumber={game.levelNumber}
      levelName={isPalettePreview ? 'All Swatches' : 'Nuts & Bolts'}
      difficulty={game.difficulty}
      clearedCount={solvedCount}
      totalCount={totalColorTargets}
      points={points}
      speed2x={fastSpeed}
      muted={muted}
      status={showWinModal ? 'won' : 'playing'}
      lastReward={lastReward}
      onGoHome={onGoHome}
      onRestart={() => resetToLevel(game.levelNumber)}
      onToggleSpeed={() => setFastSpeed((f) => !f)}
      onToggleMute={onToggleMute}
      powerUps={powerUps}
      showLevels={showLevels}
      highestUnlocked={highestUnlocked}
      maxLevelGridCount={12}
      onOpenLevels={() => setShowLevels(true)}
      onCloseLevels={() => setShowLevels(false)}
      onSelectLevel={(num) => {
        onSelectLevel(num);
        resetToLevel(num);
      }}
      onNextLevel={() => {
        onSelectLevel(game.levelNumber + 1);
        resetToLevel(game.levelNumber + 1);
      }}
    >
      <main className="bolts-stage nuts-3d-backdrop">
        <NutsBoltsStage3D
          sessionKey={sessionKey}
          containers={displayContainers}
          selectedIdx={isPalettePreview ? null : game.selectedIdx}
          hint={isPalettePreview ? null : hint}
          extraAdded={game.extraAdded}
          extraDisabled={extraDisabled}
          fastSpeed={fastSpeed}
          hideExtraStub={isPalettePreview}
          onBoltClick={handleBoltClick}
          onExtraBoltClick={handleExtraBolt}
        />
      </main>
    </GameShell>
  );
};
