import React from 'react';
import type { SkinId } from '../game/types';

export interface ModeTileMeta {
  id: SkinId;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  icon: string;
}

export const MODE_TILES: ModeTileMeta[] = [
  {
    id: 'ants',
    title: 'Ant Colony',
    subtitle: 'Perimeter pixel clearing • Walking 3D ants',
    badge: 'Perimeter',
    accent: '#7c3aed',
    icon: '🐜',
  },
  {
    id: 'nanobots',
    title: 'Nano Swarm',
    subtitle: '8-way diagonal gaps • Walking cyber bots',
    badge: '8-Way',
    accent: '#0ea5e9',
    icon: '🤖',
  },
  {
    id: 'bees',
    title: 'Honeycomb Bees',
    subtitle: 'Coloured-stripe bees collecting flowers',
    badge: 'Flowers',
    accent: '#f59e0b',
    icon: '🐝',
  },
  {
    id: 'balloons',
    title: 'Balloon Pop',
    subtitle: 'Darts pop balloons with nothing in front',
    badge: 'Front-Only',
    accent: '#ef4444',
    icon: '🎈',
  },
  {
    id: 'nuts',
    title: 'Nuts & Bolts',
    subtitle: '3D hexagonal nut sorting on steel bolts',
    badge: '3D Sort',
    accent: '#f97316',
    icon: '🔩',
  },
  {
    id: 'liquid',
    title: 'Liquid 3D',
    subtitle: 'Glass tube pouring with 3D liquid layers',
    badge: '3D Pour',
    accent: '#06b6d4',
    icon: '🧪',
  },
  {
    id: 'loop',
    title: 'Loop Shooter',
    subtitle: 'Orbiting colour blasters on conveyor track',
    badge: 'Conveyor',
    accent: '#a855f7',
    icon: '🐷',
  },
  {
    id: 'conveyor',
    title: 'Conveyor Sort',
    subtitle: 'Load matching blocks into 5 sorting trucks',
    badge: 'Belt Sort',
    accent: '#22c55e',
    icon: '🚚',
  },
];

interface ModeModalProps {
  currentSkin: SkinId;
  onSelectSkin: (skin: SkinId) => void;
  onClose: () => void;
}

export const ModeModal: React.FC<ModeModalProps> = ({
  currentSkin,
  onSelectSkin,
  onClose,
}) => {
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card modes" onClick={(e) => e.stopPropagation()}>
        <h2>Select Mode / Theme</h2>
        <p className="modal-subtitle">Choose a visual style or ruleset tile</p>
        <div className="mode-tiles-grid">
          {MODE_TILES.map((tile) => {
            const active = tile.id === currentSkin;
            return (
              <button
                key={tile.id}
                type="button"
                className={`mode-tile ${active ? 'active' : ''}`}
                style={{ '--tile-accent': tile.accent } as React.CSSProperties}
                onClick={() => onSelectSkin(tile.id)}
              >
                <div className="mode-tile-icon">{tile.icon}</div>
                <div className="mode-tile-body">
                  <div className="mode-tile-head">
                    <span className="mode-tile-title">{tile.title}</span>
                    <span className="mode-tile-badge">{tile.badge}</span>
                  </div>
                  <div className="mode-tile-sub">{tile.subtitle}</div>
                </div>
              </button>
            );
          })}
        </div>
        <button type="button" className="btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
    </div>
  );
};
