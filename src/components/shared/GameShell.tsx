import React from 'react';
import { Coins, FastForward, Grid3X3, Home, RotateCcw, Volume2, VolumeX } from 'lucide-react';
import { ASSIST_COSTS, DIFFICULTY_META } from '../../game/storage';
import type { AssistType, DifficultyTier, GameStatus } from '../../game/types';

export interface SharedPowerUp {
  type: AssistType | 'undo' | 'hint' | 'extra';
  icon: React.ReactNode;
  label: string;
  count: number;
  cost: number;
  countText?: string;
  active?: boolean;
  disabled?: boolean;
  onClick: () => void;
}

interface GameShellProps {
  levelNumber: number;
  levelName: string;
  difficulty: DifficultyTier;
  clearedCount: number;
  totalCount: number;
  points: number;
  speed2x: boolean;
  muted: boolean;
  status: GameStatus;
  lastReward: number | null;
  bannerText?: string | null;
  onCancelBanner?: () => void;
  onGoHome: () => void;
  onRestart: () => void;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  powerUps: SharedPowerUp[];
  showLevels: boolean;
  highestUnlocked: number;
  maxLevelGridCount: number;
  onOpenLevels: () => void;
  onCloseLevels: () => void;
  onSelectLevel: (level: number) => void;
  onNextLevel: () => void;
  extraSlotUsed?: boolean;
  assists?: Record<AssistType, number>;
  onRescueExtraSlot?: () => void;
  onRescueClearColor?: () => void;
  children: React.ReactNode;
}

export const GameShell: React.FC<GameShellProps> = ({
  levelNumber,
  levelName,
  difficulty,
  clearedCount,
  totalCount,
  points,
  speed2x,
  muted,
  status,
  lastReward,
  bannerText,
  onCancelBanner,
  onGoHome,
  onRestart,
  onToggleSpeed,
  onToggleMute,
  powerUps,
  showLevels,
  highestUnlocked,
  maxLevelGridCount,
  onOpenLevels,
  onCloseLevels,
  onSelectLevel,
  onNextLevel,
  extraSlotUsed,
  assists,
  onRescueExtraSlot,
  onRescueClearColor,
  children,
}) => {
  const pct = totalCount > 0 ? Math.min(100, Math.round((clearedCount / totalCount) * 100)) : 0;
  const diffInfo = DIFFICULTY_META[difficulty];

  return (
    <div className="game-shell-inner">
      <header className="top-bar">
        <div className="top-bar-left">
          <button
            type="button"
            className="icon-pill home-pill toy-press"
            onClick={onGoHome}
            title="Home & Engines"
            aria-label="Back to home screen"
          >
            <Home size={16} />
          </button>
          <button
            type="button"
            className="icon-pill toy-press"
            onClick={onOpenLevels}
            title="Levels"
            aria-label="Open level select"
          >
            <Grid3X3 size={16} />
          </button>
          <button
            type="button"
            className="icon-pill toy-press"
            onClick={onRestart}
            title="Restart Level"
            aria-label="Restart level"
          >
            <RotateCcw size={15} />
          </button>
        </div>

        <div className="top-bar-center">
          <div className="level-title-row">
            <span className="level-title">Lvl {levelNumber}</span>
            <span className={`diff-chip ${difficulty}`}>{diffInfo.label}</span>
          </div>
          <div className="progress-track" aria-label={`Progress ${pct}%`}>
            <div className="progress-fill" style={{ width: `${pct}%` }} />
          </div>
        </div>

        <div className="top-bar-right">
          <div className="points-pill" title="Points">
            <Coins size={14} />
            <span>{points}</span>
          </div>
          <button
            type="button"
            className={`speed-pill toy-press ${speed2x ? 'active' : ''}`}
            onClick={onToggleSpeed}
            title="Toggle 2x Speed"
          >
            <FastForward size={14} />
            <span>2x</span>
          </button>
          <button
            type="button"
            className="icon-pill toy-press"
            onClick={onToggleMute}
            title={muted ? 'Unmute' : 'Mute'}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          >
            {muted ? <VolumeX size={15} /> : <Volume2 size={15} />}
          </button>
        </div>
      </header>

      {bannerText && (
        <div className="mode-banner">
          <span>{bannerText}</span>
          {onCancelBanner && (
            <button type="button" className="mode-cancel toy-press" onClick={onCancelBanner}>
              Cancel
            </button>
          )}
        </div>
      )}

      {children}

      <footer
        className={`assist-bar ${
          powerUps.length === 3 ? 'assist-bar-3' : powerUps.length === 2 ? 'assist-bar-2' : ''
        }`}
      >
        {powerUps.map((pu) => (
          <button
            key={pu.type}
            type="button"
            className={`assist-btn toy-press ${pu.active ? 'active' : ''} ${
              pu.disabled ? 'disabled' : ''
            }`}
            onClick={pu.onClick}
            disabled={pu.disabled}
            title={pu.label}
            aria-label={pu.label}
          >
            <div className="assist-icon">{pu.icon}</div>
            {pu.countText ? (
              <span className="assist-badge free">{pu.countText}</span>
            ) : pu.count > 0 ? (
              <span className="assist-badge free">{pu.count}</span>
            ) : (
              <span className={`assist-badge cost ${points >= pu.cost ? 'can-buy' : 'no-buy'}`}>
                {pu.cost}
              </span>
            )}
          </button>
        ))}
      </footer>

      {status === 'won' && (
        <div className="modal-backdrop">
          <div className="modal-card win">
            <h2>Level {levelNumber} Cleared!</h2>
            <p className="modal-subtitle">
              {levelName} • {diffInfo.label} ({diffInfo.badge})
            </p>
            {lastReward !== null && <div className="reward-badge">+{lastReward} Points</div>}
            <div className="modal-actions">
              <button type="button" className="btn-primary toy-press" onClick={onNextLevel}>
                Next Level
              </button>
              <button type="button" className="btn-secondary toy-press" onClick={onRestart}>
                Replay
              </button>
              <button type="button" className="btn-secondary toy-press" onClick={onGoHome}>
                Home
              </button>
            </div>
          </div>
        </div>
      )}

      {status === 'jammed' && (
        <div className="modal-backdrop">
          <div className="modal-card jam">
            <h2>Dock Jammed!</h2>
            <p className="modal-subtitle">
              All dock sockets are filled and no dispensers can reach exposed matching blocks.
            </p>
            <div className="modal-actions">
              {onRescueExtraSlot &&
                !extraSlotUsed &&
                assists &&
                (assists.extraSlot > 0 || points >= ASSIST_COSTS.extraSlot) && (
                  <button
                    type="button"
                    className="btn-primary toy-press"
                    onClick={onRescueExtraSlot}
                  >
                    Use Extra Socket (
                    {assists.extraSlot > 0 ? '1 Free' : `${ASSIST_COSTS.extraSlot} pts`})
                  </button>
                )}
              {onRescueClearColor &&
                assists &&
                (assists.clearColor > 0 || points >= ASSIST_COSTS.clearColor) && (
                  <button
                    type="button"
                    className="btn-accent toy-press"
                    onClick={onRescueClearColor}
                  >
                    Clear Colour (
                    {assists.clearColor > 0 ? '1 Free' : `${ASSIST_COSTS.clearColor} pts`})
                  </button>
                )}
              <button type="button" className="btn-secondary toy-press" onClick={onRestart}>
                Retry Level
              </button>
              <button type="button" className="btn-secondary toy-press" onClick={onGoHome}>
                Home
              </button>
            </div>
          </div>
        </div>
      )}

      {showLevels && (
        <div className="modal-backdrop" onClick={onCloseLevels}>
          <div className="modal-card levels" onClick={(e) => e.stopPropagation()}>
            <h2>Select Level</h2>
            <p className="modal-subtitle">
              {diffInfo.label} Mode • 15 handcrafted + Endless
            </p>
            <div className="levels-grid">
              {Array.from(
                { length: Math.max(maxLevelGridCount, highestUnlocked) },
                (_, i) => i + 1,
              ).map((num) => {
                const unlocked = num <= highestUnlocked;
                const current = num === levelNumber;
                return (
                  <button
                    key={num}
                    type="button"
                    disabled={!unlocked}
                    className={`level-tile toy-press ${current ? 'current' : ''} ${
                      unlocked ? 'unlocked' : 'locked'
                    }`}
                    onClick={() => onSelectLevel(num)}
                  >
                    {num}
                  </button>
                );
              })}
            </div>
            <button type="button" className="btn-secondary toy-press" onClick={onCloseLevels}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
