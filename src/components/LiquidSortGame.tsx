import React, { useEffect, useRef, useState } from 'react';
import { Lightbulb, Plus, Undo2 } from 'lucide-react';
import {
  addExtraSortContainer,
  applySortMove,
  canMoveSort,
  createSortLevel,
  findSortHint,
  isContainerSolved,
  splitIntoBalancedRows,
  undoSortMove,
  type SortContainer,
  type SortGameState,
} from '../game/sortEngine';
import { calculateLevelReward } from '../game/storage';
import type { DifficultyTier } from '../game/types';
import { sfx } from '../render/audio';
import { TOY_PALETTE } from '../render/palette';
import { GameShell, type SharedPowerUp } from './shared/GameShell';

interface LiquidSortGameProps {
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

interface PourTravelState {
  fromIdx: number;
  toIdx: number;
  color: string;
  dx: number;
  dy: number;
  tiltDeg: number;
}

const EXTRA_COST = 100;

export const LiquidSortGame: React.FC<LiquidSortGameProps> = ({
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
  const [game, setGame] = useState<SortGameState>(() =>
    createSortLevel(levelNumber, 'liquid', difficulty),
  );
  const lastConfigRef = useRef(`${levelNumber}_${difficulty}`);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const pourTimerRef = useRef<number | null>(null);
  const [hint, setHint] = useState<{ fromIdx: number; toIdx: number } | null>(null);
  const [pouring, setPouring] = useState<PourTravelState | null>(null);
  const [fastSpeed, setFastSpeed] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [lastReward, setLastReward] = useState<number | null>(null);

  useEffect(() => {
    const key = `${levelNumber}_${difficulty}`;
    if (lastConfigRef.current !== key) {
      lastConfigRef.current = key;
      setGame(createSortLevel(levelNumber, 'liquid', difficulty));
      setHint(null);
      setPouring(null);
      setLastReward(null);
    }
  }, [difficulty, levelNumber]);

  useEffect(() => {
    return () => {
      if (pourTimerRef.current !== null) window.clearTimeout(pourTimerRef.current);
    };
  }, []);

  const resetToLevel = (lvl: number) => {
    lastConfigRef.current = `${lvl}_${difficulty}`;
    setGame(createSortLevel(lvl, 'liquid', difficulty));
    setHint(null);
    setPouring(null);
    setLastReward(null);
    setShowLevels(false);
  };

  const handleTubeClick = (idx: number) => {
    if (game.status !== 'playing' || pouring) return;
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

    if (canMoveSort(game, game.selectedIdx, idx)) {
      const fromIdx = game.selectedIdx;
      const topItem =
        game.containers[fromIdx].items[game.containers[fromIdx].items.length - 1];
      const streamColor = TOY_PALETTE[topItem.color].fill;

      // Measure DOM distance between source & destination tubes for true travelling flask pour
      let dx = 0;
      let dy = -48;
      let tiltDeg = 52;
      const stageEl = stageRef.current;
      if (stageEl) {
        const fromEl = stageEl.querySelector<HTMLElement>(`[data-tube-idx="${fromIdx}"]`);
        const toEl = stageEl.querySelector<HTMLElement>(`[data-tube-idx="${idx}"]`);
        if (fromEl && toEl) {
          const rF = fromEl.getBoundingClientRect();
          const rT = toEl.getBoundingClientRect();
          const fCx = rF.left + rF.width / 2;
          const tCx = rT.left + rT.width / 2;
          const pourFromLeft = fCx <= tCx;
          dx = tCx - fCx + (pourFromLeft ? -28 : 28);
          dy = rT.top - rF.top - 48;
          tiltDeg = pourFromLeft ? 54 : -54;
        }
      }

      setPouring({ fromIdx, toIdx: idx, color: streamColor, dx, dy, tiltDeg });
      sfx.playLiquidPour();

      const delay = fastSpeed ? 175 : 330;
      if (pourTimerRef.current !== null) window.clearTimeout(pourTimerRef.current);
      pourTimerRef.current = window.setTimeout(() => {
        setGame((prev) => {
          const next: SortGameState = {
            ...prev,
            containers: prev.containers.map((c) => ({ ...c, items: [...c.items] })),
            history: [...prev.history],
          };
          const res = applySortMove(next, fromIdx, idx);
          if (res?.unlockedBuffer) {
            sfx.playSlotClear();
          }
          if (next.status === 'won') {
            sfx.playWin();
            const emptyCount = next.containers.filter((c) => c.items.length === 0).length;
            const reward = calculateLevelReward(
              next.levelNumber,
              emptyCount,
              next.difficulty,
            );
            setLastReward(reward);
            onWin(reward);
          }
          return next;
        });
        setPouring(null);
      }, delay);
    } else if (game.containers[idx].items.length > 0) {
      sfx.playSelect();
      setGame({ ...game, selectedIdx: idx });
    } else {
      sfx.playBlocked();
      setGame({ ...game, selectedIdx: null });
    }
  };

  const handleUndo = () => {
    if (pouring) return;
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
    if (pouring) return;
    const found = findSortHint(game);
    if (found) {
      sfx.playAssist();
      setHint(found);
      setGame({ ...game, selectedIdx: found.fromIdx });
    } else {
      sfx.playBlocked();
    }
  };

  const handleExtraTube = () => {
    if (game.extraAdded || pouring) return;
    if (!onSpendExtra()) return;
    const next: SortGameState = { ...game, containers: [...game.containers] };
    if (addExtraSortContainer(next)) {
      sfx.playAssist();
      setGame(next);
    }
  };

  const solvedCount = game.containers.filter(
    (c) => !c.locked && c.items.length === c.capacity && isContainerSolved(c),
  ).length;
  const totalColorTargets = Math.max(
    1,
    game.containers.filter((c) => !c.id.startsWith('sc_empty') && !c.id.startsWith('sc_extra'))
      .length,
  );

  const indexedContainers = game.containers.map((tube, idx) => ({ tube, idx }));
  const shelfRows = splitIntoBalancedRows(indexedContainers);

  const undoDisabled =
    Boolean(pouring) ||
    game.history.length === 0 ||
    (game.undosRemaining !== null && game.undosRemaining <= 0);

  const powerUps: SharedPowerUp[] = [
    {
      type: 'undo',
      icon: <Undo2 size={24} strokeWidth={2.5} color="#475569" />,
      label: 'Undo Pour',
      count: game.undosRemaining ?? 1,
      countText: game.undosRemaining === null ? '∞' : String(game.undosRemaining),
      cost: 0,
      disabled: undoDisabled,
      onClick: handleUndo,
    },
    {
      type: 'extra',
      icon: <Plus size={26} strokeWidth={2.7} color="#16a34a" />,
      label: 'Extra Flask',
      count: extraFreeCount,
      cost: EXTRA_COST,
      disabled: game.extraAdded || (extraFreeCount <= 0 && points < EXTRA_COST),
      onClick: handleExtraTube,
    },
    {
      type: 'hint',
      icon: <Lightbulb size={25} strokeWidth={2.5} color="#ca8a04" />,
      label: 'Hint Pour',
      count: 1,
      countText: 'Hint',
      cost: 0,
      onClick: handleHint,
    },
  ];

  return (
    <GameShell
      levelNumber={game.levelNumber}
      levelName="Liquid 3D"
      difficulty={game.difficulty}
      clearedCount={solvedCount}
      totalCount={totalColorTargets}
      points={points}
      speed2x={fastSpeed}
      muted={muted}
      status={game.status}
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
      <main className="tubes-stage alchemy-bg" ref={stageRef}>
        <div className="shelves-stack">
          {shelfRows.map((rowItems, rIdx) => (
            <div key={rIdx} className="alchemy-rack-row">
              <div className="shelf-items-row">
                {rowItems.map(({ tube, idx }) => (
                  <Tube3DView
                    key={tube.id}
                    idx={idx}
                    tube={tube}
                    isSelected={game.selectedIdx === idx}
                    pouringFrom={pouring?.fromIdx === idx ? pouring : null}
                    isPouringTo={pouring?.toIdx === idx}
                    pourColor={pouring?.color}
                    isHintFrom={hint?.fromIdx === idx}
                    isHintTo={hint?.toIdx === idx}
                    isSolved={!tube.locked && tube.items.length === tube.capacity && isContainerSolved(tube)}
                    onClick={() => handleTubeClick(idx)}
                  />
                ))}
              </div>
              <div className="alchemy-shelf-ledge" aria-hidden="true" />
            </div>
          ))}
        </div>
      </main>
    </GameShell>
  );
};

interface Tube3DViewProps {
  idx: number;
  tube: SortContainer;
  isSelected: boolean;
  pouringFrom: PourTravelState | null;
  isPouringTo: boolean;
  pourColor?: string;
  isHintFrom: boolean;
  isHintTo: boolean;
  isSolved: boolean;
  onClick: () => void;
}

const Tube3DView: React.FC<Tube3DViewProps> = ({
  idx,
  tube,
  isSelected,
  pouringFrom,
  isPouringTo,
  pourColor,
  isHintFrom,
  isHintTo,
  isSolved,
  onClick,
}) => {
  const clipId = `tubeClip_${tube.id}`;
  const unlockPal = tube.unlockColor ? TOY_PALETTE[tube.unlockColor] : null;

  const travelStyle = pouringFrom
    ? ({
        transform: `translate(${pouringFrom.dx}px, ${pouringFrom.dy}px) rotate(${pouringFrom.tiltDeg}deg)`,
        zIndex: 25,
      } as React.CSSProperties)
    : undefined;

  return (
    <button
      type="button"
      data-tube-idx={idx}
      style={travelStyle}
      className={`tube-unit ${isSelected && !pouringFrom ? 'selected' : ''} ${
        pouringFrom ? 'pouring-travel' : ''
      } ${isPouringTo ? 'pouring-to' : ''} ${tube.locked ? 'is-locked-buffer' : ''} ${
        isHintFrom ? 'hint-from' : ''
      } ${isHintTo ? 'hint-to' : ''} ${isSolved ? 'solved' : ''}`}
      onClick={onClick}
      aria-label={
        tube.locked && unlockPal
          ? `Locked flask — complete ${unlockPal.name} to unlock`
          : `Test tube with ${tube.items.length} liquid layers`
      }
    >
      <svg viewBox="0 0 72 152" className="tube-svg">
        <defs>
          <clipPath id={clipId}>
            <path d="M16 20 L56 20 L56 122 A20 20 0 0 1 16 122 Z" />
          </clipPath>
          <linearGradient id={`glass_${tube.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.44)" />
            <stop offset="22%" stopColor="rgba(255,255,255,0.12)" />
            <stop offset="65%" stopColor="rgba(255,255,255,0.02)" />
            <stop offset="88%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0.5)" />
          </linearGradient>
        </defs>

        {/* Ground shadow */}
        <ellipse cx="36" cy="146" rx="20" ry="4.5" fill="rgba(0,0,0,0.42)" />

        {/* Glass interior backdrop */}
        <path
          d="M16 20 L56 20 L56 122 A20 20 0 0 1 16 122 Z"
          fill="rgba(255, 255, 255, 0.08)"
        />

        {/* Continuous curved pour ribbon & rising foam bubbles in receiving flask */}
        {isPouringTo && pourColor && (
          <g>
            <line
              x1="36"
              y1="-14"
              x2="36"
              y2="118"
              stroke={pourColor}
              strokeWidth="6.5"
              strokeLinecap="round"
              className="pour-stream"
            />
            <ellipse cx="36" cy="108" rx="16" ry="5" fill="#ffffff" opacity="0.55" />
            <circle cx="30" cy="98" r="3" fill="#ffffff" opacity="0.7" />
            <circle cx="42" cy="92" r="2.2" fill="#ffffff" opacity="0.7" />
          </g>
        )}

        {/* 3D Cylindrical Liquid Layers + ? mystery bands */}
        <g clipPath={`url(#${clipId})`}>
          {tube.items.map((item, layerIdx) => {
            const pal = TOY_PALETTE[item.color];
            const layerH = 26;
            const yTop = 114 - layerIdx * layerH;
            const isTopLayer = layerIdx === tube.items.length - 1;
            const fillTop = item.mystery ? '#94a3b8' : pal.highlight;
            const fillMid = item.mystery ? '#64748b' : pal.fill;
            const fillBot = item.mystery ? '#334155' : pal.extrudeWall;

            return (
              <g key={item.id}>
                <defs>
                  <linearGradient id={`liq_${item.id}`} x1="0%" y1="0%" x2="100%" y2="0%">
                    <stop offset="0%" stopColor={fillTop} />
                    <stop offset="30%" stopColor={fillMid} />
                    <stop offset="78%" stopColor={fillMid} />
                    <stop offset="100%" stopColor={fillBot} />
                  </linearGradient>
                </defs>
                <rect
                  x="15"
                  y={yTop}
                  width="42"
                  height={layerH + 8}
                  fill={`url(#liq_${item.id})`}
                />
                <ellipse
                  cx="36"
                  cy={yTop}
                  rx="20"
                  ry={isTopLayer ? 5.2 : 3.5}
                  fill={fillTop}
                  opacity={isTopLayer ? 0.94 : 0.48}
                />
                {item.mystery ? (
                  <text
                    x="36"
                    y={yTop + 15}
                    textAnchor="middle"
                    fontSize="13"
                    fontWeight="900"
                    fill="#f8fafc"
                  >
                    ?
                  </text>
                ) : (
                  <circle
                    cx={26 + (layerIdx % 3) * 8}
                    cy={yTop + 14}
                    r="2.1"
                    fill="rgba(255,255,255,0.48)"
                  />
                )}
              </g>
            );
          })}
        </g>

        {/* Cylindrical 3D Glass Overlay + Specular Reflection */}
        <path
          d="M16 20 L56 20 L56 122 A20 20 0 0 1 16 122 Z"
          fill={`url(#glass_${tube.id})`}
          stroke="rgba(226, 232, 240, 0.88)"
          strokeWidth="2.4"
        />
        <path
          d="M21 26 L21 120 Q21 130 28 135"
          stroke="rgba(255, 255, 255, 0.65)"
          strokeWidth="2.4"
          strokeLinecap="round"
          fill="none"
        />

        {/* Flared Glass Rim */}
        <ellipse
          cx="36"
          cy="17"
          rx="23"
          ry="5.5"
          fill="rgba(255, 255, 255, 0.16)"
          stroke="#e2e8f0"
          strokeWidth="2.4"
        />

        {/* Padlocked Cork & Key-Colour Gem for Master Locked Buffer */}
        {tube.locked && (
          <g className="padlock-overlay">
            <rect
              x="21"
              y="10"
              width="30"
              height="14"
              rx="4"
              fill="#b45309"
              stroke="#191630"
              strokeWidth="2"
            />
            <path
              d="M26 70 V58 A10 10 0 0 1 46 58 V70"
              fill="none"
              stroke="#e2e8f0"
              strokeWidth="4"
              strokeLinecap="round"
            />
            <rect
              x="21"
              y="70"
              width="30"
              height="26"
              rx="6"
              fill={unlockPal ? unlockPal.fill : '#f59e0b'}
              stroke="#191630"
              strokeWidth="2.4"
            />
            <circle cx="36" cy="81" r="3.6" fill="#191630" />
            <rect x="34.2" y="83" width="3.6" height="7" rx="1.5" fill="#191630" />
          </g>
        )}

        {/* Solved sparkle badge */}
        {isSolved && (
          <text x="36" y="10" textAnchor="middle" fontSize="13">
            ✨
          </text>
        )}
      </svg>
    </button>
  );
};
