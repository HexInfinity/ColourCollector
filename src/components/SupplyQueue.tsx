import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link2, Lock } from 'lucide-react';
import { canPickBox, findLinkedPartner } from '../game/engine';
import type { ColorId, GameState, QueueBox } from '../game/types';
import { sfx } from '../render/audio';
import { TOY_PALETTE } from '../render/palette';
import { VinylDispenserSvg } from './shared/VinylDispenserSvg';

interface SupplyQueueProps {
  gameState: Pick<
    GameState,
    'skin' | 'columns' | 'activeMode' | 'maxSlots' | 'status' | 'slots'
  >;
  onPickBox: (colIndex: number, rowIndex: number) => void;
  onSelectColorFromQueue: (color: ColorId) => void;
  canPickOverride?: (colIndex: number, rowIndex: number) => boolean;
}

interface LinkEndpoint {
  col: number;
  row: number;
  box: QueueBox;
}

interface VisibleLinkPair {
  groupId: string;
  a: LinkEndpoint;
  b: LinkEndpoint;
}

interface StageLayout {
  width: number;
  height: number;
  centers: Record<string, { x: number; y: number }>;
}

const MAX_VISIBLE_ROWS = 3;

function socketOffsetAlong(ux: number, uy: number, rx = 29, ry = 22): number {
  const denom = Math.hypot(ux / rx, uy / ry);
  return denom > 0.0001 ? 1 / denom : 24;
}

export const SupplyQueue: React.FC<SupplyQueueProps> = ({
  gameState,
  onPickBox,
  onSelectColorFromQueue,
  canPickOverride,
}) => {
  const stageRef = useRef<HTMLDivElement | null>(null);
  const timerRef = useRef<number | null>(null);
  const [layout, setLayout] = useState<StageLayout>({ width: 320, height: 170, centers: {} });
  const [pulsingLinkId, setPulsingLinkId] = useState<string | null>(null);
  const [unlockHintCell, setUnlockHintCell] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const columnsSig = gameState.columns
    .map((col) =>
      col
        .slice(0, MAX_VISIBLE_ROWS)
        .map((b) => `${b.id}:${b.linkedGroupId ?? ''}`)
        .join(','),
    )
    .join('|');

  // Measure actual cell centers relative to .queue-grid-stage for responsive SVG alignment
  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    const measure = () => {
      const stageRect = stage.getBoundingClientRect();
      if (stageRect.width <= 0 || stageRect.height <= 0) return;

      const centers: Record<string, { x: number; y: number }> = {};
      const cellEls = stage.querySelectorAll<HTMLElement>('[data-cell]');
      cellEls.forEach((el) => {
        const key = el.dataset.cell;
        if (!key) return;
        const r = el.getBoundingClientRect();
        centers[key] = {
          x: r.left - stageRect.left + r.width / 2,
          y: r.top - stageRect.top + r.height / 2,
        };
      });
      setLayout({ width: stageRect.width, height: stageRect.height, centers });
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(stage);
    return () => ro.disconnect();
  }, [columnsSig, gameState.maxSlots]);

  // Discover ALL visible linked pairs regardless of horizontal, diagonal, or deeper-row offsets
  const visibleLinks: VisibleLinkPair[] = (() => {
    const groups = new Map<string, LinkEndpoint[]>();
    for (let c = 0; c < 4; c++) {
      const col = gameState.columns[c];
      for (let r = 0; r < col.length; r++) {
        const box = col[r];
        if (!box.linkedGroupId) continue;
        const list = groups.get(box.linkedGroupId) ?? [];
        list.push({ col: c, row: r, box });
        groups.set(box.linkedGroupId, list);
      }
    }

    const pairs: VisibleLinkPair[] = [];
    for (const [groupId, eps] of groups.entries()) {
      if (eps.length < 2) continue;
      // Sort left-to-right by column so pairs and trios render consecutive connectors A—B—C
      eps.sort((x, y) => x.col - y.col || x.row - y.row);
      for (let i = 0; i < eps.length - 1; i++) {
        const a = eps[i];
        const b = eps[i + 1];
        if (a.row < MAX_VISIBLE_ROWS || b.row < MAX_VISIBLE_ROWS) {
          pairs.push({ groupId, a, b });
        }
      }
    }
    return pairs;
  })();

  const getCellCenter = (col: number, row: number): { x: number; y: number } => {
    const key = `${col}_${row}`;
    if (layout.centers[key]) return layout.centers[key];
    return {
      x: ((col + 0.5) / 4) * layout.width,
      y: ((Math.min(row, MAX_VISIBLE_ROWS - 1) + 0.5) / MAX_VISIBLE_ROWS) * layout.height,
    };
  };

  const triggerBlockedFeedback = (colIdx: number, rowIdx: number, box: QueueBox) => {
    sfx.playBlocked();
    let hintKey: string | null = rowIdx > 0 ? `${colIdx}_0` : null;

    if (box.linkedGroupId) {
      setPulsingLinkId(box.linkedGroupId);
      const partner = findLinkedPartner(
        gameState.columns,
        colIdx,
        rowIdx,
        box.linkedGroupId,
      );
      if (partner && partner.row > 0) {
        hintKey = `${partner.col}_0`;
      }
    } else {
      setPulsingLinkId(null);
    }

    setUnlockHintCell(hintKey);
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setPulsingLinkId(null);
      setUnlockHintCell(null);
    }, 750);
  };

  const rows = Array.from({ length: MAX_VISIBLE_ROWS }, (_, r) => r);

  return (
    <div className="queue-container">
      <div className="queue-grid-stage" ref={stageRef}>
        {rows.map((rowIdx) => (
          <div key={rowIdx} className="queue-row">
            {[0, 1, 2, 3].map((colIdx) => {
              const box = gameState.columns[colIdx][rowIdx];
              const cellKey = `${colIdx}_${rowIdx}`;
              if (!box) {
                return (
                  <div
                    key={colIdx}
                    data-cell={cellKey}
                    className="queue-cell-placeholder"
                  />
                );
              }

              const pal = TOY_PALETTE[box.color];
              const selectable =
                gameState.activeMode === 'clearColor' ||
                (canPickOverride
                  ? canPickOverride(colIdx, rowIdx)
                  : canPickBox(gameState as GameState, colIdx, rowIdx));

              const partner = box.linkedGroupId
                ? findLinkedPartner(gameState.columns, colIdx, rowIdx, box.linkedGroupId)
                : null;
              const isLinkedWaitFront =
                rowIdx === 0 &&
                !selectable &&
                Boolean(box.linkedGroupId) &&
                gameState.activeMode === 'normal';
              const isLinkTugged = Boolean(
                box.linkedGroupId && pulsingLinkId === box.linkedGroupId,
              );
              const isUnlockTarget = unlockHintCell === cellKey;

              const titleText = isLinkedWaitFront && partner
                ? `Linked to column ${partner.col + 1}${partner.row > 0 ? ' (clear blocker above it first)' : ' (needs 2 free dock slots)'}`
                : undefined;

              return (
                <div key={box.id} data-cell={cellKey} className="queue-cell-wrap">
                  <button
                    type="button"
                    aria-disabled={!selectable}
                    title={titleText}
                    className={`queue-dispenser ${rowIdx === 0 ? 'front' : 'queued'} ${
                      selectable ? 'selectable toy-press' : 'locked'
                    } ${box.linkedGroupId ? 'is-linked' : ''} ${
                      isLinkTugged ? 'link-tug-active' : ''
                    } ${isUnlockTarget ? 'unlock-next-pulse' : ''} ${
                      gameState.activeMode === 'pickAny' ? 'pick-any-glow' : ''
                    } ${gameState.activeMode === 'clearColor' ? 'clear-target' : ''}`}
                    style={{
                      background: `linear-gradient(180deg, ${pal.highlight}44, ${pal.shade}dd)`,
                      borderBottomColor: pal.extrudeWall,
                    }}
                    onClick={() => {
                      if (gameState.activeMode === 'clearColor') {
                        onSelectColorFromQueue(box.color);
                      } else if (selectable) {
                        onPickBox(colIdx, rowIdx);
                      } else {
                        triggerBlockedFeedback(colIdx, rowIdx, box);
                      }
                    }}
                    aria-label={`${pal.name} ${box.count}${
                      isLinkedWaitFront ? ' (linked, clear partner column first)' : ''
                    }`}
                  >
                    <div className="dispenser-toy-wrap">
                      <VinylDispenserSvg
                        variant={gameState.skin}
                        color={box.color}
                        active={selectable && rowIdx === 0}
                        blocked={isLinkedWaitFront}
                      />
                    </div>
                    <span className="toy-num-outline queue-count">{box.count}</span>

                    {isLinkedWaitFront && (
                      <span className="queue-chain-badge" aria-hidden="true">
                        <Link2 size={10} strokeWidth={2.9} />
                      </span>
                    )}

                    {!selectable && rowIdx > 0 && (
                      <span className="queue-lock" aria-hidden="true">
                        <Lock size={11} strokeWidth={2.6} />
                      </span>
                    )}
                  </button>
                </div>
              );
            })}
          </div>
        ))}

        {/* Bold 3D dual-colour pipes spanning across any linked pair (horizontal, diagonal, or off-bottom) */}
        {visibleLinks.length > 0 && (
          <svg
            className="queue-links-svg"
            viewBox={`0 0 ${Math.max(1, layout.width)} ${Math.max(1, layout.height)}`}
            aria-hidden="true"
          >
            {visibleLinks.map(({ groupId, a, b }) => {
              const cA = getCellCenter(a.col, a.row);
              const offBottom = b.row >= MAX_VISIBLE_ROWS;
              const colAnchorBottom =
                layout.centers[`${b.col}_${MAX_VISIBLE_ROWS - 1}`]?.x ??
                ((b.col + 0.5) / 4) * layout.width;
              const cB = offBottom
                ? { x: colAnchorBottom, y: layout.height + 6 }
                : getCellCenter(b.col, b.row);

              const dx = cB.x - cA.x;
              const dy = cB.y - cA.y;
              const dist = Math.hypot(dx, dy);
              if (dist < 1) return null;

              const ux = dx / dist;
              const uy = dy / dist;
              const nx = -uy;
              const ny = ux;

              const startOff = Math.min(dist * 0.35, socketOffsetAlong(ux, uy));
              const endOff = offBottom
                ? 11
                : Math.min(dist * 0.35, socketOffsetAlong(ux, uy));

              const p1 = { x: cA.x + ux * startOff, y: cA.y + uy * startOff };
              const p2 = { x: cB.x - ux * endOff, y: cB.y - uy * endOff };
              const mid = { x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 };
              const angleDeg = (Math.atan2(dy, dx) * 180) / Math.PI;

              const palA = TOY_PALETTE[a.box.color];
              const palB = TOY_PALETTE[b.box.color];
              const isTugged = pulsingLinkId === groupId;

              return (
                <g
                  key={`${groupId}_${a.col}_${b.col}`}
                  className={`link-pipe-group ${isTugged ? 'tugged' : ''}`}
                >
                  {/* Drop shadow */}
                  <line
                    x1={p1.x}
                    y1={p1.y + 2.5}
                    x2={p2.x}
                    y2={p2.y + 2.5}
                    stroke="rgba(10, 8, 28, 0.5)"
                    strokeWidth={13}
                    strokeLinecap="round"
                  />

                  {/* Dark casing & socket rings */}
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#191630"
                    strokeWidth={12}
                    strokeLinecap="round"
                  />
                  <circle cx={p1.x} cy={p1.y} r={6.5} fill="#191630" />
                  {!offBottom && <circle cx={p2.x} cy={p2.y} r={6.5} fill="#191630" />}

                  {/* Dual-colour half-pipes matching both linked dispensers */}
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={mid.x}
                    y2={mid.y}
                    stroke={palA.fill}
                    strokeWidth={7.5}
                    strokeLinecap="round"
                  />
                  <line
                    x1={mid.x}
                    y1={mid.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke={palB.fill}
                    strokeWidth={7.5}
                    strokeLinecap="round"
                  />
                  <circle cx={p1.x} cy={p1.y} r={4} fill={palA.highlight} />
                  {!offBottom && <circle cx={p2.x} cy={p2.y} r={4} fill={palB.highlight} />}

                  {/* Specular rim highlight */}
                  <line
                    x1={p1.x + nx * 1.8}
                    y1={p1.y + ny * 1.8 - 1.2}
                    x2={p2.x + nx * 1.8}
                    y2={p2.y + ny * 1.8 - 1.2}
                    stroke="rgba(255, 250, 232, 0.58)"
                    strokeWidth={2}
                    strokeLinecap="round"
                  />

                  {/* Cream-gold center coupler collar */}
                  <g transform={`translate(${mid.x}, ${mid.y}) rotate(${angleDeg})`}>
                    <rect
                      x={-3.5}
                      y={-7.5}
                      width={7}
                      height={15}
                      rx={3}
                      fill="#fff6e5"
                      stroke="#191630"
                      strokeWidth={2}
                    />
                  </g>

                  {/* Buried off-bottom partner indicator pill */}
                  {offBottom && (
                    <g transform={`translate(${cB.x}, ${cB.y - 2})`}>
                      <rect
                        x={-20}
                        y={-10}
                        width={40}
                        height={20}
                        rx={8}
                        fill={palB.fill}
                        stroke="#191630"
                        strokeWidth={2.5}
                      />
                      <text
                        x={0}
                        y={1}
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#ffffff"
                        stroke="#191630"
                        strokeWidth={3}
                        paintOrder="stroke"
                        fontFamily="var(--font-display)"
                        fontWeight={700}
                        fontSize={11}
                      >
                        ↓{b.box.count}
                      </text>
                    </g>
                  )}
                </g>
              );
            })}
          </svg>
        )}
      </div>
    </div>
  );
};
