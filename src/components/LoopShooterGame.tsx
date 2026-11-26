import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Crosshair, PlusSquare, Shuffle, Sparkles } from 'lucide-react';
import {
  applyLoopClearColor,
  applyLoopExtraSlot,
  applyLoopShuffle,
  canLaunchLoopBox,
  createLoopLevel,
  getShooterLoopGeometry,
  launchFromQueue,
  launchFromSlot,
  tickLoopGame,
  type LoopGameState,
} from '../game/loopEngine';
import {
  ASSIST_COSTS,
  ASSIST_INFO,
  calculateLevelReward,
} from '../game/storage';
import type { AssistType, ColorId, DifficultyTier } from '../game/types';
import { sfx } from '../render/audio';
import { JuiceController } from '../render/juice';
import { TOY_PALETTE } from '../render/palette';
import { draw3DLoopShooter, getVoxelTileStamp } from '../render/toy3d';
import { SupplyQueue } from './SupplyQueue';
import { DockTray } from './shared/DockTray';
import { GameShell, type SharedPowerUp } from './shared/GameShell';

interface LoopShooterGameProps {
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

export const LoopShooterGame: React.FC<LoopShooterGameProps> = ({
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
  const juiceRef = useRef<JuiceController>(new JuiceController());
  const stateRef = useRef<LoopGameState>(createLoopLevel(levelNumber, difficulty));
  const lastConfigRef = useRef<string>(`${levelNumber}_${difficulty}`);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [, setVersion] = useState(0);
  const [showLevels, setShowLevels] = useState(false);
  const [lastReward, setLastReward] = useState<number | null>(null);

  const forceRender = useCallback(() => setVersion((v) => v + 1), []);

  const resetLevel = useCallback(
    (lvl: number, diff = difficulty) => {
      juiceRef.current.reset();
      stateRef.current = createLoopLevel(lvl, diff);
      lastConfigRef.current = `${lvl}_${diff}`;
      setLastReward(null);
      setShowLevels(false);
      onSelectLevel(lvl);
      forceRender();
    },
    [difficulty, forceRender, onSelectLevel],
  );

  useEffect(() => {
    const key = `${levelNumber}_${difficulty}`;
    if (lastConfigRef.current !== key) {
      lastConfigRef.current = key;
      juiceRef.current.reset();
      stateRef.current = createLoopLevel(levelNumber, difficulty);
      setLastReward(null);
      forceRender();
    }
  }, [difficulty, forceRender, levelNumber]);

  useEffect(() => {
    let rafId = 0;
    let lastTime = performance.now();
    let syncAccum = 0;

    const frame = (now: number) => {
      const dt = (now - lastTime) / 1000;
      lastTime = now;

      const state = stateRef.current;
      const frozen = juiceRef.current.update(dt);

      if (!frozen) {
        const ev = tickLoopGame(state, dt, speed2x ? 2 : 1);
        if (ev.popped > 0) {
          sfx.playBlaster();
        }
        if (ev.iceCracked > 0) {
          sfx.playIceCrack();
          juiceRef.current.addTrauma(0.18);
        }
        if (ev.shieldBroken > 0) {
          sfx.playCrateBreak();
          juiceRef.current.triggerHitstop(0.04);
          juiceRef.current.addTrauma(0.42);
          juiceRef.current.spawnShockwave(
            state.cols / 2,
            state.rows / 2,
            '#38bdf8',
            Math.max(state.cols, state.rows) * 0.45,
          );
        }
        if (ev.won) {
          sfx.playWin();
          const unused = state.slots.filter((s) => s === null).length;
          const reward = calculateLevelReward(state.levelNumber, unused, state.difficulty);
          setLastReward(reward);
          onWin(reward);
        }
        if (ev.jammed) sfx.playJam();

        syncAccum += dt;
        if (
          ev.popped > 0 ||
          ev.iceCracked > 0 ||
          ev.shieldBroken > 0 ||
          ev.won ||
          ev.jammed ||
          syncAccum >= 0.08
        ) {
          syncAccum = 0;
          forceRender();
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) drawLoopCanvas(canvas, ctx, state, juiceRef.current, now);
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [forceRender, onWin, speed2x]);

  const state = stateRef.current;

  const handleQueueClick = (colIdx: number, rowIdx = 0) => {
    const wasPickAny = state.activeMode === 'pickAny';
    if (launchFromQueue(state, colIdx, rowIdx)) {
      if (wasPickAny) {
        onConsumeAssist('pickAny');
        sfx.playAssist();
      } else {
        sfx.playSelect();
      }
      forceRender();
    }
  };

  const handleSlotClick = (slotIdx: number) => {
    if (launchFromSlot(state, slotIdx)) {
      sfx.playSelect();
      forceRender();
    }
  };

  const handleClearColor = (color: ColorId) => {
    if (state.activeMode !== 'clearColor') return;
    if (!onConsumeAssist('clearColor')) {
      state.activeMode = 'normal';
      forceRender();
      return;
    }
    applyLoopClearColor(state, color);
    sfx.playAssist();
    juiceRef.current.addTrauma(0.28);
    if (state.status === 'won') {
      sfx.playWin();
      const unused = state.slots.filter((s) => s === null).length;
      const reward = calculateLevelReward(state.levelNumber, unused, state.difficulty);
      setLastReward(reward);
      onWin(reward);
    }
    forceRender();
  };

  const handleAssist = (type: AssistType) => {
    if (type === 'extraSlot') {
      if (state.extraSlotUsed || !onConsumeAssist('extraSlot')) return;
      applyLoopExtraSlot(state);
      sfx.playAssist();
      forceRender();
    } else if (type === 'pickAny') {
      if (state.activeMode !== 'pickAny' && assists.pickAny <= 0 && points < ASSIST_COSTS.pickAny) {
        return;
      }
      state.activeMode = state.activeMode === 'pickAny' ? 'normal' : 'pickAny';
      forceRender();
    } else if (type === 'clearColor') {
      if (
        state.activeMode !== 'clearColor' &&
        assists.clearColor <= 0 &&
        points < ASSIST_COSTS.clearColor
      ) {
        return;
      }
      state.activeMode = state.activeMode === 'clearColor' ? 'normal' : 'clearColor';
      forceRender();
    } else if (type === 'shuffle') {
      if (!onConsumeAssist('shuffle')) return;
      if (applyLoopShuffle(state)) {
        sfx.playAssist();
        forceRender();
      }
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (state.activeMode !== 'clearColor') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const cssW = rect.width;
    const cssH = rect.height;
    const trackPad = 30;
    const cellSize = Math.max(
      5,
      Math.floor(
        Math.min((cssW - trackPad * 2) / state.cols, (cssH - trackPad * 2) / state.rows),
      ),
    );
    const boardX = (cssW - cellSize * state.cols) / 2;
    const boardY = (cssH - cellSize * state.rows) / 2;
    const col = Math.floor((e.clientX - rect.left - boardX) / cellSize);
    const row = Math.floor((e.clientY - rect.top - boardY) / cellSize);
    const color = state.grid[row]?.[col] as ColorId | null | undefined;
    if (color) {
      handleClearColor(color);
    }
  };

  const powerUps: SharedPowerUp[] = [
    {
      type: 'extraSlot',
      icon: <PlusSquare size={26} strokeWidth={2.4} color="#22c55e" />,
      label: ASSIST_INFO.extraSlot.label,
      count: assists.extraSlot,
      cost: ASSIST_COSTS.extraSlot,
      disabled:
        state.extraSlotUsed ||
        (assists.extraSlot <= 0 && points < ASSIST_COSTS.extraSlot),
      onClick: () => handleAssist('extraSlot'),
    },
    {
      type: 'pickAny',
      icon: <Crosshair size={26} strokeWidth={2.4} color="#0284c7" />,
      label: ASSIST_INFO.pickAny.label,
      count: assists.pickAny,
      cost: ASSIST_COSTS.pickAny,
      active: state.activeMode === 'pickAny',
      disabled:
        state.activeMode !== 'pickAny' &&
        assists.pickAny <= 0 &&
        points < ASSIST_COSTS.pickAny,
      onClick: () => handleAssist('pickAny'),
    },
    {
      type: 'clearColor',
      icon: <Sparkles size={26} strokeWidth={2.4} color="#ec4899" />,
      label: ASSIST_INFO.clearColor.label,
      count: assists.clearColor,
      cost: ASSIST_COSTS.clearColor,
      active: state.activeMode === 'clearColor',
      disabled:
        state.activeMode !== 'clearColor' &&
        assists.clearColor <= 0 &&
        points < ASSIST_COSTS.clearColor,
      onClick: () => handleAssist('clearColor'),
    },
    {
      type: 'shuffle',
      icon: <Shuffle size={26} strokeWidth={2.4} color="#8b5cf6" />,
      label: ASSIST_INFO.shuffle.label,
      count: assists.shuffle,
      cost: ASSIST_COSTS.shuffle,
      disabled: assists.shuffle <= 0 && points < ASSIST_COSTS.shuffle,
      onClick: () => handleAssist('shuffle'),
    },
  ];

  const bannerText =
    state.activeMode === 'pickAny'
      ? 'Pick Any: Launch any blaster in the queue!'
      : state.activeMode === 'clearColor'
        ? 'Clear Colour: Tap any colour on board, dock, or queue!'
        : null;

  return (
    <GameShell
      levelNumber={state.levelNumber}
      levelName={state.levelName}
      difficulty={state.difficulty}
      clearedCount={state.clearedPixels}
      totalCount={state.totalPixels}
      points={points}
      speed2x={speed2x}
      muted={muted}
      status={state.status}
      lastReward={lastReward}
      bannerText={bannerText}
      onCancelBanner={() => {
        state.activeMode = 'normal';
        forceRender();
      }}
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
      onSelectLevel={(lvl) => resetLevel(lvl)}
      onNextLevel={() => resetLevel(state.levelNumber + 1)}
      extraSlotUsed={state.extraSlotUsed}
      assists={assists}
      onRescueExtraSlot={() => handleAssist('extraSlot')}
      onRescueClearColor={() => {
        state.status = 'playing';
        handleAssist('clearColor');
      }}
    >
      <main className="board-stage">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className={`board-canvas ${state.activeMode === 'clearColor' ? 'cursor-crosshair' : ''}`}
        />
      </main>

      <section className="controls-stage">
        <DockTray
          slots={state.slots}
          variant="loop"
          clearColorMode={state.activeMode === 'clearColor'}
          onSlotClick={(idx) => handleSlotClick(idx)}
          onSelectColorFromSlot={(color) => handleClearColor(color)}
        />
        <SupplyQueue
          gameState={state}
          canPickOverride={(col, row) => canLaunchLoopBox(state, col, row)}
          onPickBox={(col, row) => handleQueueClick(col, row)}
          onSelectColorFromQueue={(color) => handleClearColor(color)}
        />
      </section>
    </GameShell>
  );
};

function drawLoopCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  state: LoopGameState,
  juice: JuiceController,
  now: number,
) {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(200, Math.floor(rect.width));
  const cssH = Math.max(200, Math.floor(rect.height));

  if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.translate(juice.shakeOffsetX, juice.shakeOffsetY);

  const trackPad = 30;
  const cellSize = Math.max(
    5,
    Math.floor(Math.min((cssW - trackPad * 2) / state.cols, (cssH - trackPad * 2) / state.rows)),
  );
  const gridW = cellSize * state.cols;
  const gridH = cellSize * state.rows;
  const boardX = Math.floor((cssW - gridW) / 2);
  const boardY = Math.floor((cssH - gridH) / 2);

  // Outer sculpted 3D purple-magenta molded track housing
  ctx.save();
  ctx.shadowColor = 'rgba(10, 8, 28, 0.48)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.roundRect(boardX - 27, boardY - 27, gridW + 54, gridH + 54, 28);
  ctx.fillStyle = '#4c1d95';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(boardX - 27, boardY - 27, gridW + 54, gridH + 54, 28);
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Recessed dark conveyor groove channel
  ctx.beginPath();
  ctx.roundRect(boardX - 18, boardY - 18, gridW + 36, gridH + 36, 22);
  ctx.strokeStyle = '#2e1065';
  ctx.lineWidth = 14;
  ctx.stroke();

  // Animated clockwise roller dashes inside groove
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(boardX - 18, boardY - 18, gridW + 36, gridH + 36, 22);
  ctx.strokeStyle = 'rgba(232, 121, 249, 0.42)';
  ctx.lineWidth = 8;
  ctx.setLineDash([7, 11]);
  ctx.lineDashOffset = -(now * 0.045);
  ctx.stroke();
  ctx.restore();

  // Bottom-right Launcher Gate archway at loopPos = 0
  const gateX = boardX + gridW - cellSize * 0.2;
  const gateY = boardY + gridH + 17;
  ctx.fillStyle = '#1e1b4b';
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.roundRect(gateX - 14, gateY - 9, 28, 18, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#fde047';
  ctx.font = `700 9px 'Fredoka', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('GO', gateX, gateY + 0.5);

  // Inner diorama pit
  ctx.beginPath();
  ctx.roundRect(boardX - 5, boardY - 5, gridW + 10, gridH + 10, 11);
  ctx.fillStyle = '#1b1738';
  ctx.fill();
  ctx.strokeStyle = '#6d28d9';
  ctx.lineWidth = 2;
  ctx.stroke();

  // 2.5D Extruded Voxels in top-to-bottom painter's order (via offscreen stamp cache)
  for (let r = 0; r < state.rows; r++) {
    for (let c = 0; c < state.cols; c++) {
      const color = state.grid[r][c];
      if (!color) continue;
      const frozen = Boolean(state.iceGrid[r]?.[c]);
      const { canvas: stamp, extrudeDepth } = getVoxelTileStamp(
        color,
        cellSize,
        dpr,
        'cube',
        frozen,
      );
      ctx.drawImage(
        stamp,
        boardX + c * cellSize,
        boardY + r * cellSize,
        cellSize,
        cellSize + extrudeDepth + 2,
      );
    }
  }

  // Active directional energy shields on shielded edges
  for (const sh of state.edgeShields) {
    if (sh.hp <= 0) continue;
    ctx.save();
    ctx.strokeStyle = '#38bdf8';
    ctx.shadowColor = '#38bdf8';
    ctx.shadowBlur = 10;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    let bx = boardX + gridW / 2;
    let by = boardY - 6;
    ctx.beginPath();
    if (sh.edge === 'top') {
      ctx.moveTo(boardX + 4, boardY - 4);
      ctx.lineTo(boardX + gridW - 4, boardY - 4);
      bx = boardX + gridW / 2;
      by = boardY - 6;
    } else if (sh.edge === 'right') {
      ctx.moveTo(boardX + gridW + 4, boardY + 4);
      ctx.lineTo(boardX + gridW + 4, boardY + gridH - 4);
      bx = boardX + gridW + 5;
      by = boardY + gridH / 2;
    } else {
      ctx.moveTo(boardX - 4, boardY + 4);
      ctx.lineTo(boardX - 4, boardY + gridH - 4);
      bx = boardX - 5;
      by = boardY + gridH / 2;
    }
    ctx.stroke();
    ctx.restore();

    // Outlined shield HP pill
    ctx.fillStyle = '#0f172a';
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(bx - 16, by - 9, 32, 18, 9);
    ctx.fill();
    ctx.stroke();
    ctx.font = `700 10px 'Fredoka', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#e0f2fe';
    ctx.fillText(`🛡${sh.hp}`, bx, by + 0.5);
  }

  // Shrinking popping voxels
  for (const pc of state.poppingCells) {
    const t = Math.min(1, pc.life / pc.maxLife);
    const s = 1 - t;
    if (s <= 0.05) continue;
    const pal = TOY_PALETTE[pc.color];
    const sz = cellSize * s;
    const cx = boardX + (pc.col + 0.5) * cellSize;
    const cy = boardY + (pc.row + 0.5) * cellSize - Math.sin(t * Math.PI) * cellSize * 0.25;
    ctx.fillStyle = pal.fill;
    ctx.beginPath();
    ctx.roundRect(cx - sz / 2, cy - sz / 2, sz, sz, Math.max(2, sz * 0.2));
    ctx.fill();
  }

  // Shockwaves
  for (const sw of juice.shockwaves) {
    const alpha = Math.max(0, 1 - sw.life / sw.maxLife);
    ctx.save();
    ctx.globalAlpha = alpha * 0.85;
    ctx.strokeStyle = sw.color;
    ctx.lineWidth = Math.max(1.5, 4 * alpha);
    ctx.beginPath();
    ctx.arc(
      boardX + sw.x * cellSize,
      boardY + sw.y * cellSize,
      sw.radius * cellSize,
      0,
      Math.PI * 2,
    );
    ctx.stroke();
    ctx.restore();
  }

  // Plasma bolts
  for (const proj of state.projectiles) {
    const sx = boardX + proj.fromX * cellSize;
    const sy = boardY + proj.fromY * cellSize;
    const tx = boardX + (proj.targetCol + 0.5) * cellSize;
    const ty = boardY + (proj.targetRow + 0.5) * cellSize;
    const px = sx + (tx - sx) * proj.progress;
    const py = sy + (ty - sy) * proj.progress;
    const pal = TOY_PALETTE[proj.color];

    // Glowing plasma trail
    const trailT = Math.max(0, proj.progress - 0.18);
    ctx.strokeStyle = pal.specular;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(sx + (tx - sx) * trailT, sy + (ty - sy) * trailT);
    ctx.lineTo(px, py);
    ctx.stroke();

    ctx.fillStyle = pal.fill;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(px, py, 4.8, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // 3D Vinyl Piggy Shooters riding orbital loop with firing recoil
  for (const shooter of state.conveyorShooters) {
    const geo = getShooterLoopGeometry(shooter.loopPos, state.rows, state.cols);
    const cx = boardX + geo.x * cellSize;
    const cy = boardY + geo.y * cellSize;
    draw3DLoopShooter(
      ctx,
      cx,
      cy,
      geo.angle,
      shooter.color,
      shooter.ammo,
      shooter.recoil ?? 0,
      14,
    );
  }

  // Particles
  for (const p of state.particles) {
    const alpha = Math.max(0, 1 - p.life / p.maxLife);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(boardX + p.x * cellSize, boardY + p.y * cellSize, p.size, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.restore();
}
