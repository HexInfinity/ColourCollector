import React from 'react';
import { Lock } from 'lucide-react';
import type { ColorId, SkinId, SlotBox } from '../../game/types';
import { TOY_PALETTE } from '../../render/palette';
import { VinylDispenserSvg } from './VinylDispenserSvg';

interface DockTrayProps {
  slots: (SlotBox | null)[];
  variant: SkinId;
  clearColorMode: boolean;
  onSlotClick?: (slotIndex: number, slot: SlotBox) => void;
  onSelectColorFromSlot?: (color: ColorId) => void;
}

/**
 * Reusable recessed dark socket dock tray (4/5/6 wells) shared across
 * Colony Swarm, Loop Blaster, Balloon Pop, and Belt Triage.
 */
export const DockTray: React.FC<DockTrayProps> = ({
  slots,
  variant,
  clearColorMode,
  onSlotClick,
  onSelectColorFromSlot,
}) => {
  const occupiedCount = slots.filter((s) => s !== null).length;
  const nearDanger = occupiedCount >= slots.length - 1;

  return (
    <div
      className={`dock-tray ${nearDanger ? 'near-danger' : ''}`}
      style={{ gridTemplateColumns: `repeat(${Math.min(6, slots.length)}, 1fr)` }}
    >
      {slots.map((slot, idx) => {
        const nextSlot = idx < slots.length - 1 ? slots[idx + 1] : null;
        const isLinkedRight =
          slot !== null &&
          nextSlot !== null &&
          slot.linkedGroupId !== undefined &&
          slot.linkedGroupId === nextSlot.linkedGroupId;

        if (!slot) {
          return (
            <div
              key={`empty_${idx}`}
              className={`dock-well empty ${nearDanger ? 'danger-pulse' : ''}`}
              aria-label="Empty dock socket"
            >
              <div className="dock-well-inner" />
            </div>
          );
        }

        const pal = TOY_PALETTE[slot.color];
        const waitingPartner = Boolean(slot.linkedGroupId && slot.remaining === 0);
        const isBlocked = Boolean(slot.isBlocked && !waitingPartner);
        const interactive = clearColorMode || Boolean(onSlotClick);

        return (
          <div key={slot.id} className="slot-wrapper">
            <button
              type="button"
              className={`dock-well filled toy-press ${waitingPartner ? 'waiting-partner' : ''} ${
                isBlocked ? 'is-blocked' : ''
              } ${clearColorMode ? 'clear-target' : ''}`}
              style={{
                borderColor: slot.color === 'dark' ? pal.highlight : pal.fill,
                borderBottomColor: pal.extrudeWall,
                boxShadow:
                  'inset 0 4px 8px rgba(0, 0, 0, 0.68), 0 2px 6px rgba(0, 0, 0, 0.35)',
              }}
              onClick={() => {
                if (clearColorMode && onSelectColorFromSlot) {
                  onSelectColorFromSlot(slot.color);
                } else if (onSlotClick) {
                  onSlotClick(idx, slot);
                }
              }}
              disabled={!interactive}
              aria-label={`${pal.name} dispenser with ${slot.remaining} left${
                isBlocked ? ' (blocked)' : ''
              }`}
            >
              <div className="dock-pedestal" style={{ backgroundColor: pal.shade }} />
              <div className="dock-figurine">
                <VinylDispenserSvg variant={variant} color={slot.color} active blocked={isBlocked} />
              </div>
              <span className="toy-num-outline dock-count">{slot.remaining}</span>

              {isBlocked && (
                <span className="blocked-badge" title="No exposed targets right now">
                  <Lock size={10} strokeWidth={2.8} />
                </span>
              )}
            </button>
            {isLinkedRight && nextSlot && (
              <svg
                className="dock-link-bridge"
                viewBox="0 0 28 16"
                aria-hidden="true"
              >
                <line
                  x1={3}
                  y1={9.5}
                  x2={25}
                  y2={9.5}
                  stroke="rgba(10, 8, 28, 0.5)"
                  strokeWidth={11}
                  strokeLinecap="round"
                />
                <line
                  x1={3}
                  y1={8}
                  x2={25}
                  y2={8}
                  stroke="#191630"
                  strokeWidth={11}
                  strokeLinecap="round"
                />
                <line
                  x1={4}
                  y1={8}
                  x2={14}
                  y2={8}
                  stroke={pal.fill}
                  strokeWidth={7}
                  strokeLinecap="round"
                />
                <line
                  x1={14}
                  y1={8}
                  x2={24}
                  y2={8}
                  stroke={TOY_PALETTE[nextSlot.color].fill}
                  strokeWidth={7}
                  strokeLinecap="round"
                />
                <line
                  x1={5}
                  y1={5.8}
                  x2={23}
                  y2={5.8}
                  stroke="rgba(255, 250, 232, 0.58)"
                  strokeWidth={1.8}
                  strokeLinecap="round"
                />
                <rect
                  x={11}
                  y={1.5}
                  width={6}
                  height={13}
                  rx={2.5}
                  fill="#fff6e5"
                  stroke="#191630"
                  strokeWidth={1.8}
                />
              </svg>
            )}
          </div>
        );
      })}
    </div>
  );
};
