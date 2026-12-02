import React from 'react';
import { Coins, Play, ShieldCheck, Volume2, VolumeX } from 'lucide-react';
import { DIFFICULTY_META, skinFromEngine } from '../game/storage';
import type {
  DifficultyTier,
  EngineId,
  ModeProgress,
  SkinId,
  SorterTheme,
  SwarmTheme,
} from '../game/types';

interface HomeScreenProps {
  activeEngine: EngineId;
  swarmTheme: SwarmTheme;
  sorterTheme: SorterTheme;
  difficulty: DifficultyTier;
  modeProgress: Record<SkinId, ModeProgress>;
  points: number;
  muted: boolean;
  onSelectEngine: (engine: EngineId) => void;
  onSelectSwarmTheme: (theme: SwarmTheme) => void;
  onSelectSorterTheme: (theme: SorterTheme) => void;
  onSelectDifficulty: (tier: DifficultyTier) => void;
  onPlay: () => void;
  onToggleMute: () => void;
  syncAttention?: boolean;
  onOpenBackup: () => void;
}

interface ArcadeModeTile {
  skin: SkinId;
  engine: EngineId;
  swarmTheme?: SwarmTheme;
  sorterTheme?: SorterTheme;
  title: string;
  thumb: string;
  accent: string;
}

const ARCADE_MODES: ArcadeModeTile[] = [
  {
    skin: 'ants',
    engine: 'swarm',
    swarmTheme: 'ants',
    title: 'Ant Colony',
    thumb: '/thumbs/ants.jpg',
    accent: '#22c55e',
  },
  {
    skin: 'bees',
    engine: 'swarm',
    swarmTheme: 'bees',
    title: 'Honeycomb Bees',
    thumb: '/thumbs/bees.png',
    accent: '#f59e0b',
  },
  {
    skin: 'nanobots',
    engine: 'swarm',
    swarmTheme: 'nanobots',
    title: 'Nano Swarm',
    thumb: '/thumbs/nanobots.png',
    accent: '#38bdf8',
  },
  {
    skin: 'loop',
    engine: 'loop',
    title: 'Loop Blaster',
    thumb: '/thumbs/loop.jpg',
    accent: '#a855f7',
  },
  {
    skin: 'conveyor',
    engine: 'conveyor',
    title: 'Colour Cargo',
    thumb: '/thumbs/conveyor.jpg',
    accent: '#10b981',
  },
  {
    skin: 'balloons',
    engine: 'balloons',
    title: 'Balloon Pop',
    thumb: '/thumbs/balloons.jpg',
    accent: '#ef4444',
  },
  {
    skin: 'nuts',
    engine: 'sorter',
    sorterTheme: 'nuts',
    title: 'Nuts & Bolts',
    thumb: '/thumbs/nuts.jpg',
    accent: '#facc15',
  },
  {
    skin: 'liquid',
    engine: 'sorter',
    sorterTheme: 'liquid',
    title: 'Liquid 3D',
    thumb: '/thumbs/liquid.png',
    accent: '#06b6d4',
  },
];

export const HomeScreen: React.FC<HomeScreenProps> = ({
  activeEngine,
  swarmTheme,
  sorterTheme,
  difficulty,
  modeProgress,
  points,
  muted,
  onSelectEngine,
  onSelectSwarmTheme,
  onSelectSorterTheme,
  onSelectDifficulty,
  onPlay,
  onToggleMute,
  syncAttention = false,
  onOpenBackup,
}) => {
  const effectiveSkin = skinFromEngine(activeEngine, swarmTheme, sorterTheme);
  const activeLevel = modeProgress[effectiveSkin]?.currentLevel ?? 1;
  const diffMeta = DIFFICULTY_META[difficulty];

  const handleSelectMode = (tile: ArcadeModeTile) => {
    onSelectEngine(tile.engine);
    if (tile.swarmTheme) onSelectSwarmTheme(tile.swarmTheme);
    if (tile.sorterTheme) onSelectSorterTheme(tile.sorterTheme);
  };

  return (
    <div className="home-screen home-arcade-bg">
      <header className="home-arcade-top">
        <h1 className="home-logo home-arcade-logo">ColourCollector</h1>
        <div className="home-arcade-hud">
          <div className="home-coins-pill" title="Points">
            <Coins size={15} />
            <span>{points}</span>
          </div>
          <button
            type="button"
            className="icon-pill home-mute-btn toy-press"
            onClick={onOpenBackup}
            title={syncAttention ? 'Backup & Privacy (Sync attention needed)' : 'Backup & Privacy'}
            aria-label="Open backup and privacy"
            style={{ position: 'relative' }}
          >
            <ShieldCheck size={16} />
            {syncAttention && (
              <span
                style={{
                  position: 'absolute',
                  top: 3,
                  right: 3,
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: '#f59e0b',
                  border: '1px solid #1e1b4b',
                }}
              />
            )}
          </button>
          <button
            type="button"
            className="icon-pill home-mute-btn toy-press"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute sound' : 'Mute sound'}
          >
            {muted ? <VolumeX size={16} /> : <Volume2 size={16} />}
          </button>
        </div>
      </header>

      {/* 2x4 Visual Arcade Poster Grid */}
      <section className="arcade-grid-2x4" aria-label="Choose Game Mode">
        {ARCADE_MODES.map((tile) => {
          const isSelected = tile.skin === effectiveSkin;
          const tileLevel = modeProgress[tile.skin]?.currentLevel ?? 1;

          return (
            <button
              key={tile.skin}
              type="button"
              className={`arcade-poster-card toy-press ${isSelected ? 'active' : ''}`}
              style={{ '--tile-accent': tile.accent } as React.CSSProperties}
              onClick={() => handleSelectMode(tile)}
              aria-pressed={isSelected}
            >
              <img
                src={tile.thumb}
                alt={tile.title}
                className="arcade-poster-img"
                loading="eager"
              />
              <div className="arcade-poster-scrim" aria-hidden="true" />
              <span className="arcade-lvl-badge">Lvl {tileLevel}</span>
              <span className="arcade-poster-title">{tile.title}</span>
            </button>
          );
        })}
      </section>

      {/* 3-Tier Mechanical Difficulty Selector */}
      <div className="difficulty-bar" role="group" aria-label="Difficulty Tier">
        {(['relaxed', 'standard', 'master'] as DifficultyTier[]).map((tier) => {
          const m = DIFFICULTY_META[tier];
          return (
            <button
              key={tier}
              type="button"
              className={`diff-tier-btn toy-press ${tier} ${difficulty === tier ? 'active' : ''}`}
              onClick={() => onSelectDifficulty(tier)}
              title={m.desc}
            >
              <span>{m.label}</span>
              <span className="diff-mult">{m.badge}</span>
            </button>
          );
        })}
      </div>

      {/* Chunky Play CTA */}
      <div className="home-play-wrap">
        <button type="button" className="home-play-btn toy-press" onClick={onPlay}>
          <span className="home-play-main">
            <Play size={20} fill="#ffffff" />
            <span>Play Level {activeLevel}</span>
          </span>
          <span className="home-play-sub">
            {diffMeta.label} • {diffMeta.badge} Pts
          </span>
        </button>
      </div>
    </div>
  );
};
