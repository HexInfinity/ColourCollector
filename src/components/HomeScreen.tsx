import React from 'react';
import { Coins, Play, Volume2, VolumeX } from 'lucide-react';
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
}

interface EngineCardMeta {
  id: EngineId;
  title: string;
  subtitle: string;
  accent: string;
  icon: string;
}

const ENGINE_CARDS: EngineCardMeta[] = [
  {
    id: 'swarm',
    title: 'Colony Swarm',
    subtitle: 'Exposed-edge collectors',
    accent: '#7c3aed',
    icon: '🐜',
  },
  {
    id: 'loop',
    title: 'Loop Blaster',
    subtitle: 'Orbital conveyor shooter',
    accent: '#a855f7',
    icon: '🐷',
  },
  {
    id: 'sorter',
    title: '3D Container Sort',
    subtitle: 'Nuts & Liquid stacker',
    accent: '#06b6d4',
    icon: '🧪',
  },
  {
    id: 'conveyor',
    title: 'Colour Cargo',
    subtitle: 'Sort blocks on the belt',
    accent: '#22c55e',
    icon: '🚚',
  },
  {
    id: 'balloons',
    title: 'Balloon Pop',
    subtitle: 'Front-only dart lanes',
    accent: '#ef4444',
    icon: '🎈',
  },
];

const HeroMascot: React.FC<{ skin: SkinId }> = ({ skin }) => {
  if (skin === 'nanobots') {
    return (
      <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
        <defs>
          <radialGradient id="nanoBody" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#e0f2fe" />
            <stop offset="55%" stopColor="#38bdf8" />
            <stop offset="100%" stopColor="#0369a1" />
          </radialGradient>
        </defs>
        <ellipse cx="90" cy="158" rx="46" ry="11" fill="rgba(15,23,42,0.35)" />
        <line x1="90" y1="36" x2="90" y2="18" stroke="#1e293b" strokeWidth="6" strokeLinecap="round" />
        <circle cx="90" cy="15" r="8" fill="#fde047" stroke="#1e293b" strokeWidth="3.5" />
        <rect x="64" y="128" width="16" height="24" rx="8" fill="#64748b" stroke="#1e293b" strokeWidth="4" />
        <rect x="100" y="128" width="16" height="24" rx="8" fill="#64748b" stroke="#1e293b" strokeWidth="4" />
        <rect x="34" y="96" width="22" height="14" rx="7" fill="#94a3b8" stroke="#1e293b" strokeWidth="4" />
        <rect x="124" y="96" width="22" height="14" rx="7" fill="#94a3b8" stroke="#1e293b" strokeWidth="4" />
        <rect x="54" y="88" width="72" height="48" rx="20" fill="url(#nanoBody)" stroke="#1e293b" strokeWidth="4.5" />
        <circle cx="90" cy="112" r="11" fill="#fde047" stroke="#1e293b" strokeWidth="3" />
        <rect x="44" y="34" width="92" height="62" rx="26" fill="url(#nanoBody)" stroke="#1e293b" strokeWidth="4.5" />
        <rect x="56" y="47" width="68" height="34" rx="14" fill="#0f172a" />
        <circle cx="74" cy="64" r="9" fill="#38bdf8" />
        <circle cx="106" cy="64" r="9" fill="#38bdf8" />
        <circle cx="77" cy="61" r="3" fill="#ffffff" />
        <circle cx="109" cy="61" r="3" fill="#ffffff" />
      </svg>
    );
  }

  if (skin === 'bees') {
    return (
      <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
        <defs>
          <radialGradient id="beeGold" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#fef08a" />
            <stop offset="55%" stopColor="#facc15" />
            <stop offset="100%" stopColor="#d97706" />
          </radialGradient>
        </defs>
        <ellipse cx="90" cy="158" rx="44" ry="10" fill="rgba(15,23,42,0.32)" />
        <ellipse cx="52" cy="82" rx="28" ry="18" transform="rotate(-24 52 82)" fill="rgba(255,255,255,0.88)" stroke="#94a3b8" strokeWidth="3.5" />
        <ellipse cx="128" cy="82" rx="28" ry="18" transform="rotate(24 128 82)" fill="rgba(255,255,255,0.88)" stroke="#94a3b8" strokeWidth="3.5" />
        <ellipse cx="90" cy="112" rx="40" ry="36" fill="url(#beeGold)" stroke="#451a03" strokeWidth="4.5" />
        <path d="M54 106 Q90 118 126 106" stroke="#1e1b18" strokeWidth="10" fill="none" strokeLinecap="round" />
        <path d="M56 124 Q90 134 124 124" stroke="#1e1b18" strokeWidth="9" fill="none" strokeLinecap="round" />
        <path d="M74 42 Q64 20 52 24" stroke="#451a03" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <path d="M106 42 Q116 20 128 24" stroke="#451a03" strokeWidth="4.5" fill="none" strokeLinecap="round" />
        <circle cx="90" cy="68" r="34" fill="url(#beeGold)" stroke="#451a03" strokeWidth="4.5" />
        <ellipse cx="76" cy="68" rx="9" ry="11" fill="#ffffff" stroke="#451a03" strokeWidth="3" />
        <ellipse cx="104" cy="68" rx="9" ry="11" fill="#ffffff" stroke="#451a03" strokeWidth="3" />
        <circle cx="77" cy="69" r="5" fill="#1e1b18" />
        <circle cx="105" cy="69" r="5" fill="#1e1b18" />
        <path d="M82 82 Q90 90 98 82" stroke="#451a03" strokeWidth="3.5" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (skin === 'balloons') {
    return (
      <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
        <ellipse cx="90" cy="158" rx="44" ry="10" fill="rgba(15,23,42,0.32)" />
        <path d="M62 110 Q75 135 90 152" stroke="#e2e8f0" strokeWidth="3" fill="none" />
        <path d="M118 110 Q105 135 90 152" stroke="#e2e8f0" strokeWidth="3" fill="none" />
        <path d="M90 100 L90 152" stroke="#e2e8f0" strokeWidth="3" fill="none" />
        <ellipse cx="58" cy="76" rx="28" ry="34" fill="#2ed573" stroke="#14532d" strokeWidth="4" />
        <ellipse cx="122" cy="76" rx="28" ry="34" fill="#ffd426" stroke="#713f12" strokeWidth="4" />
        <ellipse cx="90" cy="64" rx="32" ry="38" fill="#ff4757" stroke="#7f1d1d" strokeWidth="4.5" />
        <ellipse cx="78" cy="48" rx="8" ry="14" transform="rotate(-20 78 48)" fill="rgba(255,255,255,0.6)" />
        <circle cx="80" cy="64" r="5" fill="#ffffff" />
        <circle cx="100" cy="64" r="5" fill="#ffffff" />
        <circle cx="81" cy="64" r="2.5" fill="#1e1b18" />
        <circle cx="101" cy="64" r="2.5" fill="#1e1b18" />
      </svg>
    );
  }

  if (skin === 'nuts') {
    return (
      <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
        <defs>
          <linearGradient id="boltSteel" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#94a3b8" />
            <stop offset="40%" stopColor="#f8fafc" />
            <stop offset="100%" stopColor="#64748b" />
          </linearGradient>
        </defs>
        <ellipse cx="90" cy="158" rx="48" ry="11" fill="rgba(15,23,42,0.35)" />
        <ellipse cx="90" cy="144" rx="46" ry="13" fill="#cbd5e1" stroke="#334155" strokeWidth="4" />
        <rect x="68" y="22" width="44" height="122" rx="16" fill="url(#boltSteel)" stroke="#334155" strokeWidth="4.5" />
        <polygon points="44,120 64,132 116,132 136,120 136,138 116,148 64,148 44,138" fill="#15803d" stroke="#14532d" strokeWidth="3.5" />
        <polygon points="44,120 64,108 116,108 136,120 116,132 64,132" fill="#2ed573" stroke="#14532d" strokeWidth="3.5" />
        <polygon points="44,92 64,104 116,104 136,92 136,110 116,120 64,120 44,110" fill="#ca8a04" stroke="#713f12" strokeWidth="3.5" />
        <polygon points="44,92 64,80 116,80 136,92 116,104 64,104" fill="#ffd426" stroke="#713f12" strokeWidth="3.5" />
        <polygon points="44,64 64,76 116,76 136,64 136,82 116,92 64,92 44,82" fill="#b91c1c" stroke="#7f1d1d" strokeWidth="3.5" />
        <polygon points="44,64 64,52 116,52 136,64 116,76 64,76" fill="#ff4757" stroke="#7f1d1d" strokeWidth="3.5" />
        <ellipse cx="90" cy="64" rx="18" ry="6.5" fill="#e2e8f0" stroke="#334155" strokeWidth="2.5" />
      </svg>
    );
  }

  if (skin === 'liquid') {
    return (
      <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
        <defs>
          <clipPath id="heroTube">
            <path d="M58 34 L122 34 L122 124 A32 32 0 0 1 58 124 Z" />
          </clipPath>
        </defs>
        <ellipse cx="90" cy="160" rx="40" ry="9" fill="rgba(15,23,42,0.35)" />
        <g clipPath="url(#heroTube)">
          <rect x="56" y="114" width="68" height="46" fill="#ff63b1" />
          <ellipse cx="90" cy="114" rx="32" ry="7" fill="#fbcfe8" />
          <rect x="56" y="84" width="68" height="32" fill="#18dcff" />
          <ellipse cx="90" cy="84" rx="32" ry="7" fill="#82eeff" />
          <rect x="56" y="56" width="68" height="30" fill="#ffd426" />
          <ellipse cx="90" cy="56" rx="32" ry="8" fill="#fff08a" />
        </g>
        <path d="M58 34 L122 34 L122 124 A32 32 0 0 1 58 124 Z" fill="rgba(255,255,255,0.14)" stroke="#f8fafc" strokeWidth="4.5" />
        <path d="M68 42 L68 120 Q68 134 78 140" stroke="rgba(255,255,255,0.75)" strokeWidth="4" strokeLinecap="round" fill="none" />
        <ellipse cx="90" cy="32" rx="37" ry="9" fill="rgba(255,255,255,0.22)" stroke="#f8fafc" strokeWidth="4" />
      </svg>
    );
  }

  if (skin === 'loop') {
    return (
      <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
        <defs>
          <radialGradient id="pigBlue" cx="35%" cy="30%" r="70%">
            <stop offset="0%" stopColor="#93c5fd" />
            <stop offset="55%" stopColor="#3c82ff" />
            <stop offset="100%" stopColor="#1d4ed8" />
          </radialGradient>
        </defs>
        <ellipse cx="90" cy="158" rx="48" ry="11" fill="rgba(15,23,42,0.38)" />
        <path d="M54 52 L44 26 L74 40 Z" fill="#2563eb" stroke="#1e3a8a" strokeWidth="4" strokeLinejoin="round" />
        <path d="M126 52 L136 26 L106 40 Z" fill="#2563eb" stroke="#1e3a8a" strokeWidth="4" strokeLinejoin="round" />
        <rect x="52" y="128" width="20" height="22" rx="8" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="4" />
        <rect x="108" y="128" width="20" height="22" rx="8" fill="#1d4ed8" stroke="#1e3a8a" strokeWidth="4" />
        <rect x="40" y="42" width="100" height="94" rx="34" fill="url(#pigBlue)" stroke="#1e3a8a" strokeWidth="4.5" />
        <rect x="58" y="64" width="14" height="14" rx="6" fill="#0f172a" />
        <rect x="108" y="64" width="14" height="14" rx="6" fill="#0f172a" />
        <circle cx="62" cy="68" r="3" fill="#ffffff" />
        <circle cx="112" cy="68" r="3" fill="#ffffff" />
        <ellipse cx="90" cy="100" rx="26" ry="22" fill="#60a5fa" stroke="#1e3a8a" strokeWidth="4" />
        <circle cx="90" cy="100" r="11" fill="#0f172a" />
      </svg>
    );
  }

  if (skin === 'conveyor') {
    return (
      <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
        <ellipse cx="90" cy="158" rx="58" ry="11" fill="rgba(15,23,42,0.35)" />
        <rect x="66" y="42" width="32" height="32" rx="6" fill="#ffd426" stroke="#854d0e" strokeWidth="3.5" />
        <rect x="100" y="42" width="32" height="32" rx="6" fill="#2ed573" stroke="#14532d" strokeWidth="3.5" />
        <rect x="82" y="16" width="32" height="32" rx="6" fill="#18dcff" stroke="#0369a1" strokeWidth="3.5" />
        <path d="M22 90 Q22 72 42 72 L60 72 L60 132 L22 132 Z" fill="#9333ea" stroke="#3b0764" strokeWidth="4" />
        <rect x="28" y="80" width="22" height="24" rx="5" fill="#7dd3fc" stroke="#3b0764" strokeWidth="3" />
        <rect x="58" y="64" width="98" height="68" rx="12" fill="#7e22ce" stroke="#3b0764" strokeWidth="4.5" />
        <rect x="68" y="74" width="78" height="44" rx="8" fill="#4c1d95" />
        <circle cx="48" cy="136" r="15" fill="#1e293b" stroke="#f8fafc" strokeWidth="3" />
        <circle cx="128" cy="136" r="15" fill="#1e293b" stroke="#f8fafc" strokeWidth="3" />
      </svg>
    );
  }

  // Golden Cartoon Ant Hero
  return (
    <svg viewBox="0 0 180 180" className="hero-svg" aria-hidden="true">
      <defs>
        <radialGradient id="antGold" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#fef08a" />
          <stop offset="55%" stopColor="#fbbf24" />
          <stop offset="100%" stopColor="#d97706" />
        </radialGradient>
      </defs>
      <ellipse cx="90" cy="158" rx="46" ry="11" fill="rgba(15,23,42,0.34)" />
      <path d="M62 84 L46 124 L90 118 L134 124 L118 84 Z" fill="#312e81" stroke="#1e1b4b" strokeWidth="4" />
      <ellipse cx="106" cy="126" rx="26" ry="20" transform="rotate(-14 106 126)" fill="url(#antGold)" stroke="#78350f" strokeWidth="4" />
      <path d="M76 130 L68 152" stroke="#78350f" strokeWidth="7" strokeLinecap="round" />
      <path d="M104 132 L108 152" stroke="#78350f" strokeWidth="7" strokeLinecap="round" />
      <ellipse cx="90" cy="108" rx="22" ry="24" fill="url(#antGold)" stroke="#78350f" strokeWidth="4" />
      <path d="M66 86 L90 98 L114 86 L104 78 L76 78 Z" fill="#ef4444" stroke="#7f1d1d" strokeWidth="3.5" />
      <polygon points="90,89 96,96 90,103 84,96" fill="#fde047" stroke="#78350f" strokeWidth="2" />
      <path d="M74 36 Q60 12 46 22" stroke="#d97706" strokeWidth="6" fill="none" strokeLinecap="round" />
      <path d="M106 36 Q120 12 134 22" stroke="#d97706" strokeWidth="6" fill="none" strokeLinecap="round" />
      <circle cx="90" cy="56" r="34" fill="url(#antGold)" stroke="#78350f" strokeWidth="4.5" />
      <ellipse cx="76" cy="58" rx="10" ry="12" fill="#ffffff" stroke="#78350f" strokeWidth="3" />
      <ellipse cx="104" cy="58" rx="10" ry="12" fill="#ffffff" stroke="#78350f" strokeWidth="3" />
      <circle cx="77" cy="59" r="5.5" fill="#991b1b" />
      <circle cx="105" cy="59" r="5.5" fill="#991b18" />
      <circle cx="79" cy="56" r="2.2" fill="#ffffff" />
      <circle cx="107" cy="56" r="2.2" fill="#ffffff" />
      <path d="M82 74 Q90 81 98 74" stroke="#78350f" strokeWidth="3.5" fill="none" strokeLinecap="round" />
    </svg>
  );
};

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
}) => {
  const effectiveSkin = skinFromEngine(activeEngine, swarmTheme, sorterTheme);
  const activeLevel = modeProgress[effectiveSkin]?.currentLevel ?? 1;
  const diffMeta = DIFFICULTY_META[difficulty];

  return (
    <div className="home-screen">
      {/* Clean twilight sky & cobblestone garden backdrop (no stripe artifact) */}
      <div className="home-backdrop" aria-hidden="true">
        <div className="home-lantern-glow" />
        <div className="home-cobbles" />
      </div>

      {/* Top Home HUD */}
      <header className="home-top-bar">
        <div className="home-avatar-badge" title="ColourCollector">
          <span>🐜</span>
        </div>

        <div className="home-coins-pill" title="Points">
          <Coins size={16} />
          <span>{points}</span>
        </div>

        <button
          type="button"
          className="icon-pill home-mute-btn toy-press"
          onClick={onToggleMute}
          aria-label={muted ? 'Unmute sound' : 'Mute sound'}
        >
          {muted ? <VolumeX size={17} /> : <Volume2 size={17} />}
        </button>
      </header>

      <div className="home-title-banner">
        <h1 className="home-logo">ColourCollector</h1>
      </div>

      <div className="home-hero-stage">
        <HeroMascot skin={effectiveSkin} />
      </div>

      {/* Consolidated 5-Engine Archetype Cards */}
      <section className="home-engines-list" aria-label="Choose Game Engine">
        {ENGINE_CARDS.map((card) => {
          const isSelected = card.id === activeEngine;
          const cardSkin = skinFromEngine(card.id, swarmTheme, sorterTheme);
          const cardLevel = modeProgress[cardSkin]?.currentLevel ?? 1;

          return (
            <div
              key={card.id}
              className={`engine-card ${isSelected ? 'active' : ''}`}
              style={{ '--tile-accent': card.accent } as React.CSSProperties}
            >
              <button
                type="button"
                className="engine-card-main toy-press"
                onClick={() => onSelectEngine(card.id)}
              >
                <span className="home-mode-icon">
                  {card.id === 'swarm'
                    ? swarmTheme === 'ants'
                      ? '🐜'
                      : swarmTheme === 'nanobots'
                        ? '🤖'
                        : '🐝'
                    : card.id === 'sorter'
                      ? sorterTheme === 'nuts'
                        ? '🔩'
                        : '🧪'
                      : card.icon}
                </span>
                <div className="home-mode-info">
                  <div className="home-mode-name">{card.title}</div>
                  <div className="home-mode-sub">{card.subtitle}</div>
                </div>
                <span className="engine-lvl-pill">Lvl {cardLevel}</span>
              </button>

              {card.id === 'swarm' && (
                <div className="subtheme-row" role="group" aria-label="Swarm theme">
                  {(['ants', 'nanobots', 'bees'] as SwarmTheme[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`subtheme-pill toy-press ${swarmTheme === t ? 'active' : ''}`}
                      onClick={() => {
                        onSelectEngine('swarm');
                        onSelectSwarmTheme(t);
                      }}
                    >
                      {t === 'ants' ? '🐜 Ants' : t === 'nanobots' ? '🤖 Nano' : '🐝 Bees'}
                    </button>
                  ))}
                </div>
              )}

              {card.id === 'sorter' && (
                <div className="subtheme-row" role="group" aria-label="Sorter material">
                  {(['nuts', 'liquid'] as SorterTheme[]).map((t) => (
                    <button
                      key={t}
                      type="button"
                      className={`subtheme-pill toy-press ${sorterTheme === t ? 'active' : ''}`}
                      onClick={() => {
                        onSelectEngine('sorter');
                        onSelectSorterTheme(t);
                      }}
                    >
                      {t === 'nuts' ? '🔩 Nuts & Bolts' : '🧪 Liquid 3D'}
                    </button>
                  ))}
                </div>
              )}
            </div>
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

      {/* Big Magenta-Purple Play Button */}
      <div className="home-play-wrap">
        <button type="button" className="home-play-btn toy-press" onClick={onPlay}>
          <span className="home-play-main">
            <Play size={20} fill="#ffffff" />
            <span>Level {activeLevel}</span>
          </span>
          <span className="home-play-sub">
            {diffMeta.label} • {diffMeta.badge} Pts
          </span>
        </button>
      </div>
    </div>
  );
};
