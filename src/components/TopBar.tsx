import React from 'react';
import { Coins, FastForward, Grid3X3, Home, RotateCcw, Volume2, VolumeX } from 'lucide-react';

interface TopBarProps {
  levelNumber: number;
  levelName: string;
  clearedPixels: number;
  totalPixels: number;
  points: number;
  speed2x: boolean;
  muted: boolean;
  onToggleSpeed: () => void;
  onToggleMute: () => void;
  onRestart: () => void;
  onOpenLevels: () => void;
  onGoHome: () => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  levelNumber,
  levelName,
  clearedPixels,
  totalPixels,
  points,
  speed2x,
  muted,
  onToggleSpeed,
  onToggleMute,
  onRestart,
  onOpenLevels,
  onGoHome,
}) => {
  const pct = totalPixels > 0 ? Math.round((clearedPixels / totalPixels) * 100) : 0;

  return (
    <header className="top-bar">
      <div className="top-bar-left">
        <button
          type="button"
          className="icon-pill home-pill"
          onClick={onGoHome}
          title="Home & Modes"
          aria-label="Back to home screen"
        >
          <Home size={16} />
        </button>
        <button
          type="button"
          className="icon-pill"
          onClick={onOpenLevels}
          title="Levels"
          aria-label="Open level select"
        >
          <Grid3X3 size={16} />
        </button>
        <button
          type="button"
          className="icon-pill"
          onClick={onRestart}
          title="Restart Level"
          aria-label="Restart level"
        >
          <RotateCcw size={15} />
        </button>
      </div>

      <div className="top-bar-center">
        <div className="level-title">
          Level {levelNumber} <span className="level-subtitle">• {levelName}</span>
        </div>
        <div className="progress-track" aria-label={`Progress ${pct}%`}>
          <div className="progress-fill" style={{ width: `${pct}%` }} />
        </div>
      </div>

      <div className="top-bar-right">
        <div className="points-pill" title="Points">
          <Coins size={15} />
          <span>{points}</span>
        </div>
        <button
          type="button"
          className={`speed-pill ${speed2x ? 'active' : ''}`}
          onClick={onToggleSpeed}
          title="Toggle 2x Speed"
        >
          <FastForward size={15} />
          <span>2x</span>
        </button>
        <button
          type="button"
          className="icon-pill"
          onClick={onToggleMute}
          title={muted ? 'Unmute' : 'Mute'}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
      </div>
    </header>
  );
};
