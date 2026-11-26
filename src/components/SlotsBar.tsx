import React from 'react';
import { PALETTE } from '../game/palette';
import type { ColorId, SlotBox } from '../game/types';

interface SlotsBarProps {
  slots: (SlotBox | null)[];
  clearColorMode: boolean;
  onSelectColorFromSlot: (color: ColorId) => void;
}

export const SlotsBar: React.FC<SlotsBarProps> = ({
  slots,
  clearColorMode,
  onSelectColorFromSlot,
}) => {
  return (
    <div className="slots-bar" style={{ gridTemplateColumns: `repeat(${slots.length}, 1fr)` }}>
      {slots.map((slot, idx) => {
        const nextSlot = idx < slots.length - 1 ? slots[idx + 1] : null;
        const isLinkedRight =
          slot !== null &&
          nextSlot !== null &&
          slot.linkedGroupId !== undefined &&
          slot.linkedGroupId === nextSlot.linkedGroupId;

        if (!slot) {
          return <div key={idx} className="slot-cell empty" aria-label="Empty slot" />;
        }

        const pal = PALETTE[slot.color];
        const waitingPartner = Boolean(slot.linkedGroupId && slot.remaining === 0);
        return (
          <div key={slot.id} className="slot-wrapper">
            <button
              type="button"
              className={`slot-cell filled slot-pop-in ${
                waitingPartner ? 'waiting-partner' : ''
              } ${clearColorMode ? 'clear-target' : ''}`}
              style={{
                backgroundColor: pal.fill,
                borderBottomColor: pal.shade,
                color: '#ffffff',
              }}
              onClick={() => {
                if (clearColorMode) onSelectColorFromSlot(slot.color);
              }}
              disabled={!clearColorMode}
              aria-label={`${pal.name} box with ${slot.remaining} left`}
            >
              <span className="box-count">{slot.remaining}</span>
            </button>
            {isLinkedRight && <div className="link-bar" />}
          </div>
        );
      })}
    </div>
  );
};
