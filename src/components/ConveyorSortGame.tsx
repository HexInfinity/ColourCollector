import React, { useCallback, useEffect, useRef, useState } from 'react';
import { PlusSquare, Shuffle, Sparkles, Trash2 } from 'lucide-react';
import {
  applyConveyorExtraSlot,
  clearConveyorColor,
  clearSortingTruck,
  createConveyorLevel,
  dispatchDockSlotToTruck,
  getOvalPoint,
  shuffleBeltColors,
  tapBeltCluster,
  tapSortingTruck,
  tickConveyorGame,
  type ConveyorGameState,
} from '../game/conveyorEngine';
import {
  ASSIST_COSTS,
  ASSIST_INFO,
  calculateLevelReward,
} from '../game/storage';
import type { AssistType, ColorId, DifficultyTier } from '../game/types';
import { sfx } from '../render/audio';
import { JuiceController } from '../render/juice';
import { TOY_PALETTE } from '../render/palette';
import { DockTray } from './shared/DockTray';
import { GameShell, type SharedPowerUp } from './shared/GameShell';

interface ConveyorSortGameProps {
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

interface HitTargets {
  trucks: { x: number; y: number; w: number; h: number }[];
  belt: { idx: number; x: number; y: number; r: number }[];
}

export const ConveyorSortGame: React.FC<ConveyorSortGameProps> = ({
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
  const stateRef = useRef<ConveyorGameState>(
    createConveyorLevel(levelNumber, difficulty),
  );
  const lastConfigRef = useRef(`${levelNumber}_${difficulty}`);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const hitTargetsRef = useRef<HitTargets>({ trucks: [], belt: [] });
  const [, setVersion] = useState(0);
  const [clearMode, setClearMode] = useState(false);
  const [showLevels, setShowLevels] = useState(false);
  const [lastReward, setLastReward] = useState<number | null>(null);

  const forceRender = useCallback(() => setVersion((v) => v + 1), []);

  const resetLevel = useCallback(
    (lvl: number, diff = difficulty) => {
      juiceRef.current.reset();
      stateRef.current = createConveyorLevel(lvl, diff);
      lastConfigRef.current = `${lvl}_${diff}`;
      setClearMode(false);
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
      stateRef.current = createConveyorLevel(levelNumber, difficulty);
      setClearMode(false);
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
        const ev = tickConveyorGame(state, dt, speed2x ? 2 : 1);
        if (ev.loaded > 0) sfx.playPop();
        if (ev.truckDone) {
          sfx.playSlotClear();
          juiceRef.current.triggerHitstop(0.032);
          juiceRef.current.addTrauma(0.28);
        }
        if (ev.won) {
          sfx.playWin();
          const unused = state.slots.filter((s) => s === null).length;
          const reward = calculateLevelReward(
            state.levelNumber,
            unused,
            state.difficulty,
          );
          setLastReward(reward);
          onWin(reward);
        }

        syncAccum += dt;
        if (ev.loaded > 0 || ev.truckDone || ev.won || syncAccum >= 0.08) {
          syncAccum = 0;
          forceRender();
        }
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          hitTargetsRef.current = drawConveyorCanvas(
            canvas,
            ctx,
            state,
            juiceRef.current,
            clearMode,
            now,
          );
        }
      }

      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [clearMode, forceRender, onWin, speed2x]);

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const state = stateRef.current;

    // 1. Check click on a parked truck in the inner bay
    const truckIdx = hitTargetsRef.current.trucks.findIndex(
      (r) => x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h,
    );
    if (truckIdx !== -1) {
      if (clearMode) {
        if (state.trucks[truckIdx].blocks.length > 0 && onConsumeAssist('clearColor')) {
          clearSortingTruck(state, truckIdx);
          sfx.playAssist();
          setClearMode(false);
          forceRender();
        }
        return;
      }

      const pulled = tapSortingTruck(state, truckIdx);
      if (pulled > 0) {
        sfx.playSelect();
        forceRender();
      } else {
        sfx.playBlocked();
      }
      return;
    }

    // 2. Check click on a jelly-cube cluster moving along the oval conveyor belt
    let hitBeltIdx = -1;
    let bestD = Infinity;
    for (const bt of hitTargetsRef.current.belt) {
      const d = Math.hypot(x - bt.x, y - bt.y);
      if (d <= bt.r && d < bestD) {
        bestD = d;
        hitBeltIdx = bt.idx;
      }
    }

    if (hitBeltIdx !== -1) {
      if (clearMode) {
        const c = state.beltItems[hitBeltIdx]?.color;
        if (c && onConsumeAssist('clearColor')) {
          clearConveyorColor(state, c);
          sfx.playAssist();
          setClearMode(false);
          forceRender();
        }
        return;
      }

      const res = tapBeltCluster(state, hitBeltIdx);
      if (res.jammed) {
        sfx.playJam();
      } else if (res.toTrucks > 0 || res.toDock > 0) {
        sfx.playSelect();
      } else {
        sfx.playBlocked();
      }
      forceRender();
    }
  };

  const handleDockSlotClick = (slotIdx: number) => {
    const dispatched = dispatchDockSlotToTruck(stateRef.current, slotIdx);
    if (dispatched > 0) {
      sfx.playSelect();
      forceRender();
    } else {
      sfx.playBlocked();
    }
  };

  const handleDockClearColor = (color: ColorId) => {
    if (!clearMode) return;
    if (onConsumeAssist('clearColor')) {
      clearConveyorColor(stateRef.current, color);
      sfx.playAssist();
      setClearMode(false);
      forceRender();
    }
  };

  const handleShuffleBelt = () => {
    if (!onConsumeAssist('shuffle')) return;
    if (shuffleBeltColors(stateRef.current)) {
      sfx.playAssist();
      forceRender();
    }
  };

  const handleExtraSlot = () => {
    if (stateRef.current.extraSlotUsed || !onConsumeAssist('extraSlot')) return;
    applyConveyorExtraSlot(stateRef.current);
    sfx.playAssist();
    forceRender();
  };

  const state = stateRef.current;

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
      onClick: handleExtraSlot,
    },
    {
      type: 'shuffle',
      icon: <Shuffle size={26} strokeWidth={2.4} color="#8b5cf6" />,
      label: 'Cluster Belt',
      count: assists.shuffle,
      cost: ASSIST_COSTS.shuffle,
      disabled: assists.shuffle <= 0 && points < ASSIST_COSTS.shuffle,
      onClick: handleShuffleBelt,
    },
    {
      type: 'clearColor',
      icon: clearMode ? (
        <Sparkles size={26} strokeWidth={2.4} color="#ec4899" />
      ) : (
        <Trash2 size={26} strokeWidth={2.4} color="#ec4899" />
      ),
      label: 'Flush Truck / Colour',
      count: assists.clearColor,
      cost: ASSIST_COSTS.clearColor,
      active: clearMode,
      disabled:
        !clearMode &&
        assists.clearColor <= 0 &&
        points < ASSIST_COSTS.clearColor,
      onClick: () => setClearMode((c) => !c),
    },
  ];

  const bannerText = clearMode
    ? 'Clear Colour: Tap any truck, cube cluster, or dock stack!'
    : null;

  return (
    <GameShell
      levelNumber={state.levelNumber}
      levelName={`Trucks ${state.trucksCleared}/${state.trucksGoal}`}
      difficulty={state.difficulty}
      clearedCount={state.trucksCleared}
      totalCount={state.trucksGoal}
      points={points}
      speed2x={speed2x}
      muted={muted}
      status={state.status}
      lastReward={lastReward}
      bannerText={bannerText}
      onCancelBanner={() => setClearMode(false)}
      onGoHome={onGoHome}
      onRestart={() => resetLevel(state.levelNumber)}
      onToggleSpeed={onToggleSpeed}
      onToggleMute={onToggleMute}
      powerUps={powerUps}
      showLevels={showLevels}
      highestUnlocked={highestUnlocked}
      maxLevelGridCount={12}
      onOpenLevels={() => setShowLevels(true)}
      onCloseLevels={() => setShowLevels(false)}
      onSelectLevel={(num) => resetLevel(num)}
      onNextLevel={() => resetLevel(state.levelNumber + 1)}
      extraSlotUsed={state.extraSlotUsed}
      assists={assists}
      onRescueExtraSlot={handleExtraSlot}
      onRescueClearColor={() => {
        state.status = 'playing';
        setClearMode(true);
        forceRender();
      }}
    >
      <main className="conveyor-stage">
        <canvas
          ref={canvasRef}
          onClick={handleCanvasClick}
          className="board-canvas"
          style={{ cursor: 'pointer' }}
        />
        <div className="conveyor-tip">
          {state.truckQueue.length > 0
            ? `Next manifest: ${state.truckQueue
                .slice(0, 3)
                .map((c) => TOY_PALETTE[c].name.split(' ')[0])
                .join(' • ')}`
            : 'Tap matching trucks or belt clusters to finish loading!'}
        </div>
      </main>

      <section className="controls-stage conveyor-dock-wrap">
        <DockTray
          slots={state.slots}
          variant="conveyor"
          clearColorMode={clearMode}
          onSlotClick={(idx) => handleDockSlotClick(idx)}
          onSelectColorFromSlot={(c) => handleDockClearColor(c)}
        />
      </section>
    </GameShell>
  );
};

function drawConveyorCanvas(
  canvas: HTMLCanvasElement,
  ctx: CanvasRenderingContext2D,
  state: ConveyorGameState,
  juice: JuiceController,
  clearMode: boolean,
  now: number,
): HitTargets {
  const dpr = Math.min(2.5, window.devicePixelRatio || 1);
  const rect = canvas.getBoundingClientRect();
  const cssW = Math.max(220, Math.floor(rect.width));
  const cssH = Math.max(260, Math.floor(rect.height));

  if (canvas.width !== Math.floor(cssW * dpr) || canvas.height !== Math.floor(cssH * dpr)) {
    canvas.width = Math.floor(cssW * dpr);
    canvas.height = Math.floor(cssH * dpr);
  }

  ctx.save();
  ctx.scale(dpr, dpr);
  ctx.clearRect(0, 0, cssW, cssH);
  ctx.translate(juice.shakeOffsetX, juice.shakeOffsetY);

  const cx = cssW / 2;
  const cy = cssH / 2;
  const rx = Math.min(cssW * 0.4, 148);
  const ry = Math.min(cssH * 0.42, 224);

  // Outer 3D molded purple-indigo stadium track shell
  ctx.save();
  ctx.shadowColor = 'rgba(10, 8, 28, 0.48)';
  ctx.shadowBlur = 16;
  ctx.shadowOffsetY = 6;
  ctx.beginPath();
  ctx.roundRect(cx - rx - 21, cy - ry - 21, (rx + 21) * 2, (ry + 21) * 2, 74);
  ctx.fillStyle = '#3b0764';
  ctx.fill();
  ctx.restore();

  ctx.beginPath();
  ctx.roundRect(cx - rx - 21, cy - ry - 21, (rx + 21) * 2, (ry + 21) * 2, 74);
  ctx.strokeStyle = '#c084fc';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Animated conveyor belt channel
  ctx.beginPath();
  ctx.roundRect(cx - rx, cy - ry, rx * 2, ry * 2, 56);
  ctx.strokeStyle = '#4c1d95';
  ctx.lineWidth = 36;
  ctx.stroke();

  ctx.save();
  ctx.beginPath();
  ctx.roundRect(cx - rx, cy - ry, rx * 2, ry * 2, 56);
  ctx.strokeStyle = 'rgba(216, 180, 254, 0.24)';
  ctx.lineWidth = 28;
  ctx.setLineDash([7, 13]);
  ctx.lineDashOffset = -(now * 0.032);
  ctx.stroke();
  ctx.restore();

  // Highlighted Right-Side Magnetic Loading Zone bracket
  ctx.save();
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.72)';
  ctx.lineWidth = 3.5;
  ctx.setLineDash([6, 6]);
  ctx.beginPath();
  ctx.arc(cx + rx - 4, cy, ry * 0.56, -Math.PI * 0.42, Math.PI * 0.42);
  ctx.stroke();
  ctx.restore();

  // Inner diorama pit (clipped so departing trucks enter the underpass tunnel without overlapping the belt!)
  const pitX = cx - rx + 23;
  const pitY = cy - ry + 23;
  const pitW = (rx - 23) * 2;
  const pitH = (ry - 23) * 2;

  ctx.beginPath();
  ctx.roundRect(pitX, pitY, pitW, pitH, 34);
  ctx.fillStyle = '#1b1738';
  ctx.fill();
  ctx.strokeStyle = '#6d28d9';
  ctx.lineWidth = 3;
  ctx.stroke();

  // Left-wall dark 3D Underpass Exit Tunnel Archway
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pitX - 2, cy - ry * 0.58, 18, ry * 1.16, 8);
  ctx.fillStyle = '#090717';
  ctx.fill();
  ctx.strokeStyle = '#a855f7';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.restore();

  // Clip trucks strictly inside the inner pit so departing trucks drive smoothly into the underpass
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(pitX, pitY, pitW, pitH, 34);
  ctx.clip();

  const count = state.trucks.length;
  const truckW = Math.min(pitW - 16, 182);
  const truckH = Math.min((pitH - 36) / Math.max(1, count), 60);
  const truckGap = 8;
  const totalH = truckH * count + truckGap * (count - 1);
  const startY = cy - totalH / 2;
  const truckRects: { x: number; y: number; w: number; h: number }[] = [];

  for (let i = 0; i < count; i++) {
    const truck = state.trucks[i];
    const reqColor = truck.blocks[0] ?? truck.targetColor;
    const cabPal = TOY_PALETTE[reqColor];

    // Ease-in departure left into the underpass tunnel
    const departShift =
      truck.departProgress > 0
        ? -Math.pow(truck.departProgress, 1.4) * (pitW + 40)
        : 0;
    const bounceY =
      truck.departProgress > 0
        ? Math.sin(truck.departProgress * Math.PI * 5) * 1.8
        : 0;
    const tx = cx - truckW / 2 + departShift;
    const ty = startY + i * (truckH + truckGap) + bounceY;
    truckRects.push({ x: cx - truckW / 2, y: ty, w: truckW, h: truckH });

    ctx.save();
    // Wheels
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(tx + 24, ty + truckH + 1, 6, 0, Math.PI * 2);
    ctx.arc(tx + truckW - 24, ty + truckH + 1, 6, 0, Math.PI * 2);
    ctx.fill();

    // Colour-coded truck cab showing exact required manifest colour
    ctx.beginPath();
    ctx.roundRect(tx, ty + 4, 26, truckH - 6, [12, 4, 4, 10]);
    ctx.fillStyle = cabPal.fill;
    ctx.fill();
    ctx.strokeStyle = clearMode ? '#f472b6' : cabPal.specular;
    ctx.lineWidth = 2;
    ctx.stroke();

    // Windshield
    ctx.beginPath();
    ctx.roundRect(tx + 4, ty + 9, 12, truckH - 20, 4);
    ctx.fillStyle = '#bae6fd';
    ctx.fill();

    // Cargo trailer bed
    ctx.beginPath();
    ctx.roundRect(tx + 22, ty, truckW - 22, truckH, 10);
    ctx.fillStyle = '#3b2d66';
    ctx.fill();
    ctx.strokeStyle = clearMode ? '#f472b6' : cabPal.fill;
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // 4 cargo manifest compartments showing target colour outline even when empty
    const innerX = tx + 29;
    const innerW = truckW - 36;
    const slotW = (innerW - 12) / 4;
    const slotH = truckH - 12;

    for (let s = 0; s < 4; s++) {
      const sx = innerX + s * (slotW + 4);
      const sy = ty + 6;
      const color = truck.blocks[s];
      if (!color) {
        ctx.beginPath();
        ctx.roundRect(sx, sy, slotW, slotH, 5);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        ctx.fill();
        ctx.strokeStyle = `${cabPal.fill}66`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      } else {
        const pal = TOY_PALETTE[color];
        ctx.beginPath();
        ctx.roundRect(sx, sy, slotW, slotH, 5);
        ctx.fillStyle = pal.extrudeWall;
        ctx.fill();
        ctx.beginPath();
        ctx.roundRect(sx, sy, slotW, slotH - 3, 5);
        ctx.fillStyle = pal.fill;
        ctx.fill();
        ctx.fillStyle = pal.specular;
        ctx.globalAlpha = 0.52;
        ctx.fillRect(sx + 2, sy + 2, slotW - 4, 4);
        ctx.globalAlpha = 1;
      }
    }
    ctx.restore();
  }
  ctx.restore(); // end inner pit clip

  // Dense river of 2.5D bevelled jelly cubes moving along the conveyor channel
  const beltHits: { idx: number; x: number; y: number; r: number }[] = [];
  for (let i = 0; i < state.beltItems.length; i++) {
    const item = state.beltItems[i];
    const pt = getOvalPoint(item.pos, cx, cy, rx, ry);
    const bx = pt.x + item.lateral * 0.55;
    const by = pt.y + item.lateral * 0.42;
    drawMini3DCube(ctx, bx, by, 13.5, item.color);
    beltHits.push({ idx: i, x: bx, y: by, r: 16 });
  }

  // Magnetic arc flying blocks from belt/dock into truck cargo compartments
  for (const fb of state.flyingBlocks) {
    const startPt = fb.fromDock
      ? { x: cx, y: cssH - 8 }
      : getOvalPoint(fb.fromPos, cx, cy, rx, ry);
    const rectT = truckRects[fb.toTruckIdx];
    const targetX = rectT ? rectT.x + rectT.w * 0.65 : cx;
    const targetY = rectT ? rectT.y + rectT.h / 2 : cy;
    const arcLift = Math.sin(fb.progress * Math.PI) * 38;
    const fx = startPt.x + (targetX - startPt.x) * fb.progress;
    const fy = startPt.y + (targetY - startPt.y) * fb.progress - arcLift;
    drawMini3DCube(ctx, fx, fy, 17, fb.color);
  }

  ctx.restore();
  return { trucks: truckRects, belt: beltHits };
}

function drawMini3DCube(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  size: number,
  color: keyof typeof TOY_PALETTE,
) {
  const pal = TOY_PALETTE[color];
  const half = size / 2;
  ctx.save();
  ctx.fillStyle = 'rgba(10, 8, 28, 0.36)';
  ctx.beginPath();
  ctx.roundRect(cx - half + 0.8, cy - half + 2, size, size, 4);
  ctx.fill();

  ctx.fillStyle = pal.extrudeWall;
  ctx.beginPath();
  ctx.roundRect(cx - half, cy - half, size, size, 4);
  ctx.fill();

  ctx.fillStyle = pal.fill;
  ctx.beginPath();
  ctx.roundRect(cx - half, cy - half, size, size - 2.6, 4);
  ctx.fill();

  ctx.fillStyle = pal.specular;
  ctx.globalAlpha = 0.58;
  ctx.fillRect(cx - half + 2, cy - half + 1.5, size - 4, 2.8);
  ctx.restore();
}
