import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Magnet, PlusSquare, Shuffle, Sparkles } from 'lucide-react';
import {
  applyCargoClearColor,
  applyCargoExtraBelt,
  applyCargoMagnetPull,
  applyCargoShuffle,
  createColourCargoLevel,
  getExposedCargoBayIndex,
  pourExposedCargoBlock,
  tickColourCargo,
  type ColourCargoState,
} from '../game/colourCargoEngine';
import { ASSIST_COSTS, calculateLevelReward } from '../game/storage';
import type { AssistType, DifficultyTier } from '../game/types';
import { sfx } from '../render/audio';
import { ColourCargoStage3D } from '../render/three/ColourCargoStage3D';
import { GameShell, type SharedPowerUp } from './shared/GameShell';

interface ColourCargoGameProps {
  levelNumber: number;
  difficulty: DifficultyTier;
  points: number;
  speed2x: boolean;
  muted: boolean;
  assists: Record<AssistType, number>;
  highestUnlocked: number;
  onGoHome: () => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onConsumeAssist: (type: AssistType) => boolean;
  onWin: (reward: number) => void;
  onSelectLevel: (level: number) => void;
}

export const ColourCargoGame: React.FC<ColourCargoGameProps> = ({
  levelNumber,
  difficulty,
  points,
  speed2x,
  muted,
  assists,
  highestUnlocked,
  onGoHome,
  onToggleSpeed,
  onToggleMute,
  onConsumeAssist,
  onWin,
  onSelectLevel,
}) => {
  const stateRef = useRef<ColourCargoState>(createColourCargoLevel(levelNumber, difficulty));
  const [, setTick] = useState(0);
  const [showLevels, setShowLevels] = useState(false);
  const [lastReward, setLastReward] = useState(0);
  const [clearMode, setClearMode] = useState(false);
  const wonReportedRef = useRef(false);

  const forceRender = useCallback(() => setTick((t) => t + 1), []);

  const resetLevel = useCallback(
    (lvl: number) => {
      stateRef.current = createColourCargoLevel(lvl, difficulty);
      wonReportedRef.current = false;
      setShowLevels(false);
      setClearMode(false);
      setLastReward(0);
      forceRender();
    },
    [difficulty, forceRender],
  );

  useEffect(() => {
    stateRef.current = createColourCargoLevel(levelNumber, difficulty);
    wonReportedRef.current = false;
    setClearMode(false);
    setLastReward(0);
    forceRender();
  }, [levelNumber, difficulty, forceRender]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let uiTimer = 0;

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const state = stateRef.current;

      const ev = tickColourCargo(state, dt, speed2x ? 2 : 1);
      if (ev.merged > 0) {
        sfx.playPop();
      }

      if (ev.completed && !wonReportedRef.current) {
        wonReportedRef.current = true;
        const reward = calculateLevelReward(state.levelNumber, 0, difficulty);
        setLastReward(reward);
        sfx.playWin();
        onWin(reward);
        forceRender();
      } else if (ev.lost) {
        forceRender();
      }

      uiTimer += dt;
      if (uiTimer >= 0.12) {
        uiTimer = 0;
        forceRender();
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [difficulty, forceRender, onWin, speed2x]);

  const handleTruckClick = useCallback(
    (truckIdx: number) => {
      const state = stateRef.current;
      if (state.status !== 'playing') return;

      if (clearMode) {
        const tr = state.trucks[truckIdx];
        const ex = tr ? getExposedCargoBayIndex(tr) : -1;
        const col = ex >= 0 ? tr.bays[ex].color : null;
        if (col && onConsumeAssist('clearColor')) {
          applyCargoClearColor(state, col);
          sfx.playAssist();
          setClearMode(false);
          forceRender();
        }
        return;
      }

      if (pourExposedCargoBlock(state, truckIdx)) {
        sfx.playSelect();
        forceRender();
      }
    },
    [clearMode, forceRender, onConsumeAssist],
  );

  const handleExtraBelt = () => {
    const state = stateRef.current;
    if (state.extraSlotUsed || !onConsumeAssist('extraSlot')) return;
    if (applyCargoExtraBelt(state)) {
      sfx.playAssist();
      forceRender();
    }
  };

  const handleMagnet = () => {
    const state = stateRef.current;
    if (!onConsumeAssist('pickAny')) return;
    if (applyCargoMagnetPull(state)) {
      sfx.playAssist();
      forceRender();
    }
  };

  const handleShuffle = () => {
    const state = stateRef.current;
    if (!onConsumeAssist('shuffle')) return;
    if (applyCargoShuffle(state)) {
      sfx.playAssist();
      forceRender();
    }
  };

  const state = stateRef.current;
  const beltLoad = state.beltFragments.length + state.pourStreams.length;
  const beltPct = Math.min(100, Math.round((beltLoad / Math.max(1, state.maxBeltFragments)) * 100));

  const powerUps: SharedPowerUp[] = [
    {
      type: 'extraSlot',
      icon: <PlusSquare size={26} strokeWidth={2.4} color="#22c55e" />,
      label: '+20 Belt Cap',
      count: assists.extraSlot,
      cost: ASSIST_COSTS.extraSlot,
      disabled:
        state.extraSlotUsed ||
        (assists.extraSlot <= 0 && points < ASSIST_COSTS.extraSlot),
      onClick: handleExtraBelt,
    },
    {
      type: 'pickAny',
      icon: <Magnet size={26} strokeWidth={2.4} color="#2563eb" />,
      label: 'Magnet Pull',
      count: assists.pickAny,
      cost: ASSIST_COSTS.pickAny,
      disabled:
        state.beltFragments.length === 0 ||
        (assists.pickAny <= 0 && points < ASSIST_COSTS.pickAny),
      onClick: handleMagnet,
    },
    {
      type: 'clearColor',
      icon: <Sparkles size={26} strokeWidth={2.4} color="#ec4899" />,
      label: 'Clear Colour',
      count: assists.clearColor,
      cost: ASSIST_COSTS.clearColor,
      active: clearMode,
      disabled: assists.clearColor <= 0 && points < ASSIST_COSTS.clearColor,
      onClick: () => setClearMode((m) => !m),
    },
    {
      type: 'shuffle',
      icon: <Shuffle size={26} strokeWidth={2.4} color="#8b5cf6" />,
      label: 'Shuffle Trucks',
      count: assists.shuffle,
      cost: ASSIST_COSTS.shuffle,
      disabled: assists.shuffle <= 0 && points < ASSIST_COSTS.shuffle,
      onClick: handleShuffle,
    },
  ];

  return (
    <GameShell
      levelName="Colour Cargo"
      levelNumber={state.levelNumber}
      difficulty={difficulty}
      clearedCount={state.clearedBlocks}
      totalCount={state.totalBlocks}
      points={points}
      speed2x={speed2x}
      muted={muted}
      status={state.status}
      lastReward={lastReward}
      bannerText={clearMode ? 'Tap any truck to clear its exposed colour from the belt' : undefined}
      onCancelBanner={() => setClearMode(false)}
      onGoHome={onGoHome}
      onRestart={() => resetLevel(state.levelNumber)}
      onToggleSpeed={onToggleSpeed}
      onToggleMute={onToggleMute}
      powerUps={powerUps}
      showLevels={showLevels}
      highestUnlocked={highestUnlocked}
      maxLevelGridCount={15}
      onOpenLevels={() => setShowLevels(true)}
      onCloseLevels={() => setShowLevels(false)}
      onSelectLevel={(lvl) => {
        onSelectLevel(lvl);
        resetLevel(lvl);
      }}
      onNextLevel={() => {
        const nextLvl = state.levelNumber + 1;
        onSelectLevel(nextLvl);
        resetLevel(nextLvl);
      }}
      extraSlotUsed={state.extraSlotUsed}
      assists={assists}
      onRescueExtraSlot={() => {
        if (onConsumeAssist('extraSlot') && applyCargoExtraBelt(stateRef.current)) {
          stateRef.current.status = 'playing';
          sfx.playAssist();
          forceRender();
        }
      }}
      onRescueClearColor={() => {
        stateRef.current.status = 'playing';
        setClearMode(true);
        forceRender();
      }}
    >
      <div
        style={{
          margin: '4px 14px 2px',
          padding: '6px 12px',
          borderRadius: '12px',
          background: 'rgba(30, 27, 75, 0.85)',
          border: '1px solid rgba(196, 181, 253, 0.28)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          fontSize: '12px',
          fontWeight: 700,
          color: '#f8fafc',
        }}
      >
        <span>
          Belt: {beltLoad} / {state.maxBeltFragments}
        </span>
        <div
          style={{
            flex: 1,
            height: '8px',
            borderRadius: '999px',
            background: 'rgba(15, 11, 34, 0.85)',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              height: '100%',
              width: `${beltPct}%`,
              borderRadius: '999px',
              background:
                beltPct >= 85
                  ? 'linear-gradient(90deg, #f97316, #ef4444)'
                  : 'linear-gradient(90deg, #22c55e, #eab308)',
              transition: 'width 0.16s ease',
            }}
          />
        </div>
        <span>
          Packed: {state.clearedBlocks}/{state.totalBlocks}
        </span>
      </div>

      <main className="board-stage" style={{ flex: 1, minHeight: 0 }}>
        <ColourCargoStage3D gameStateRef={stateRef} onTruckClick={handleTruckClick} />
      </main>
    </GameShell>
  );
};
