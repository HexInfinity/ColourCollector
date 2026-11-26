import React from 'react';
import { Crosshair, PlusSquare, Shuffle, Sparkles } from 'lucide-react';
import { ASSIST_INFO } from '../game/storage';
import type { AssistType } from '../game/types';

interface AssistBarProps {
  assists: Record<AssistType, number>;
  points: number;
  activeMode: 'normal' | 'pickAny' | 'clearColor';
  extraSlotUsed: boolean;
  onUseAssist: (type: AssistType) => void;
}

const ICONS: Record<AssistType, React.ReactNode> = {
  extraSlot: <PlusSquare size={27} strokeWidth={2.4} color="#22c55e" />,
  pickAny: <Crosshair size={27} strokeWidth={2.4} color="#0284c7" />,
  clearColor: <Sparkles size={27} strokeWidth={2.4} color="#ec4899" />,
  shuffle: <Shuffle size={27} strokeWidth={2.4} color="#8b5cf6" />,
};

const ORDER: AssistType[] = ['extraSlot', 'pickAny', 'clearColor', 'shuffle'];

export const AssistBar: React.FC<AssistBarProps> = ({
  assists,
  points,
  activeMode,
  extraSlotUsed,
  onUseAssist,
}) => {
  return (
    <footer className="assist-bar">
      {ORDER.map((type) => {
        const info = ASSIST_INFO[type];
        const count = assists[type];
        const canAfford = count > 0 || points >= info.cost;
        const isActive =
          (type === 'pickAny' && activeMode === 'pickAny') ||
          (type === 'clearColor' && activeMode === 'clearColor');
        const disabled =
          (type === 'extraSlot' && extraSlotUsed) || (!canAfford && !isActive);

        return (
          <button
            key={type}
            type="button"
            className={`assist-btn ${isActive ? 'active' : ''} ${disabled ? 'disabled' : ''}`}
            onClick={() => onUseAssist(type)}
            disabled={disabled}
            title={`${info.label}: ${info.shortDesc}`}
            aria-label={`${info.label} (${count > 0 ? `${count} free` : `${info.cost} pts`})`}
          >
            <div className="assist-icon">{ICONS[type]}</div>
            {count > 0 ? (
              <span className="assist-badge free">{count}</span>
            ) : (
              <span className={`assist-badge cost ${points >= info.cost ? 'can-buy' : 'no-buy'}`}>
                {info.cost}
              </span>
            )}
          </button>
        );
      })}
    </footer>
  );
};
