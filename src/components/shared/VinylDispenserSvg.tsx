import React from 'react';
import type { ColorId, SkinId } from '../../game/types';
import { TOY_PALETTE } from '../../render/palette';

interface VinylDispenserSvgProps {
  variant: SkinId;
  color: ColorId;
  active?: boolean;
  blocked?: boolean;
}

/**
 * Plump 3D vinyl toy dispenser shared by SupplyQueue and DockTray:
 * - ants: glossy coloured 3D ant figurine
 * - nanobots: glossy coloured chibi 3D nanobot figurine
 * - bees: glossy coloured 3D flower / terracotta flowerpot (dispatches yellow-black bumblebees!)
 * - balloons/loop: glossy coloured 3D blaster critter
 */
export const VinylDispenserSvg: React.FC<VinylDispenserSvgProps> = ({
  variant,
  color,
  active = false,
  blocked = false,
}) => {
  const pal = TOY_PALETTE[color];
  const gradId = `vinyl_${variant}_${color}`;
  const outlineColor = active ? '#ffffff' : '#191630';
  const strokeW = active ? 3.5 : 3;

  if (variant === 'loop') {
    // Plump 3D vinyl piggy/cannon blaster matching Pixel Flow personality
    return (
      <svg viewBox="0 0 64 64" className="vinyl-svg" aria-hidden="true">
        <defs>
          <radialGradient id={gradId} cx="32%" cy="26%" r="72%">
            <stop offset="0%" stopColor={pal.specular} />
            <stop offset="48%" stopColor={pal.fill} />
            <stop offset="100%" stopColor={pal.extrudeWall} />
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58" rx="20" ry="4" fill="rgba(0,0,0,0.38)" />
        {/* Pointy piggy ears */}
        <path d="M18 22 L12 8 L26 16 Z" fill={pal.shade} stroke={outlineColor} strokeWidth="2.8" strokeLinejoin="round" />
        <path d="M46 22 L52 8 L38 16 Z" fill={pal.shade} stroke={outlineColor} strokeWidth="2.8" strokeLinejoin="round" />
        {/* Stubby feet */}
        <rect x="17" y="48" width="10" height="9" rx="4.5" fill={pal.extrudeWall} stroke={outlineColor} strokeWidth="2.4" />
        <rect x="37" y="48" width="10" height="9" rx="4.5" fill={pal.extrudeWall} stroke={outlineColor} strokeWidth="2.4" />
        {/* Rounded 3D body */}
        <rect x="12" y="14" width="40" height="38" rx="16" fill={`url(#${gradId})`} stroke={outlineColor} strokeWidth={strokeW} />
        {/* Eyes & determined brows */}
        <rect x="20" y="23" width="6" height="6.5" rx="3" fill="#111827" />
        <rect x="38" y="23" width="6" height="6.5" rx="3" fill="#111827" />
        <circle cx="21.5" cy="24.5" r="1.4" fill="#ffffff" />
        <circle cx="39.5" cy="24.5" r="1.4" fill="#ffffff" />
        <line x1="18" y1="20" x2="27" y2="23" stroke="#191630" strokeWidth="2.5" strokeLinecap="round" />
        <line x1="46" y1="20" x2="37" y2="23" stroke="#191630" strokeWidth="2.5" strokeLinecap="round" />
        {/* Forward cannon snout nozzle */}
        <ellipse cx="32" cy="39" rx="11.5" ry="9" fill={pal.highlight} stroke="#191630" strokeWidth="2.6" />
        <circle cx="32" cy="39" r="5" fill={blocked ? '#b45309' : '#0f172a'} />
        <ellipse cx="23" cy="18" rx="6" ry="2" fill="rgba(255,255,255,0.58)" />
      </svg>
    );
  }

  if (variant === 'balloons') {
    // Glossy 3D mini-ballista / swivel dart turret
    return (
      <svg viewBox="0 0 64 64" className="vinyl-svg" aria-hidden="true">
        <defs>
          <radialGradient id={gradId} cx="32%" cy="26%" r="72%">
            <stop offset="0%" stopColor={pal.specular} />
            <stop offset="50%" stopColor={pal.fill} />
            <stop offset="100%" stopColor={pal.extrudeWall} />
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58" rx="20" ry="4" fill="rgba(0,0,0,0.36)" />
        {/* Swivel pedestal */}
        <rect x="15" y="45" width="34" height="10" rx="5" fill={pal.extrudeWall} stroke={outlineColor} strokeWidth="2.6" />
        {/* Twin feathered darts loaded upright */}
        <path d="M22 10 L26 24 L18 24 Z" fill="#f8fafc" stroke="#191630" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M42 10 L46 24 L38 24 Z" fill="#f8fafc" stroke="#191630" strokeWidth="2.2" strokeLinejoin="round" />
        {/* Domed turret housing */}
        <rect x="13" y="21" width="38" height="28" rx="14" fill={`url(#${gradId})`} stroke={outlineColor} strokeWidth={strokeW} />
        {/* Targeting visor & barrels */}
        <rect x="20" y="27" width="24" height="10" rx="5" fill="#0f172a" />
        <circle cx="27" cy="32" r="2.6" fill={blocked ? '#f59e0b' : pal.highlight} />
        <circle cx="37" cy="32" r="2.6" fill={blocked ? '#f59e0b' : pal.highlight} />
        <ellipse cx="23" cy="24" rx="6" ry="2" fill="rgba(255,255,255,0.56)" />
      </svg>
    );
  }

  if (variant === 'conveyor') {
    // Stacked 3D glossy jelly cubes for overflow holding dock sockets
    return (
      <svg viewBox="0 0 64 64" className="vinyl-svg" aria-hidden="true">
        <defs>
          <radialGradient id={gradId} cx="32%" cy="26%" r="72%">
            <stop offset="0%" stopColor={pal.specular} />
            <stop offset="50%" stopColor={pal.fill} />
            <stop offset="100%" stopColor={pal.extrudeWall} />
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58" rx="19" ry="4" fill="rgba(0,0,0,0.36)" />
        {/* Extruded cube lower wall */}
        <rect x="14" y="18" width="36" height="36" rx="10" fill={pal.extrudeWall} stroke={outlineColor} strokeWidth={strokeW} />
        {/* Top glossy jelly face */}
        <rect x="14" y="12" width="36" height="32" rx="10" fill={`url(#${gradId})`} stroke={outlineColor} strokeWidth={strokeW} />
        <rect x="19" y="16" width="16" height="5" rx="2.5" fill="rgba(255,255,255,0.58)" />
      </svg>
    );
  }

  if (variant === 'bees') {
    // Glossy coloured 3D vinyl flower in a terracotta pot
    return (
      <svg viewBox="0 0 64 64" className="vinyl-svg" aria-hidden="true">
        <defs>
          <radialGradient id={gradId} cx="32%" cy="28%" r="70%">
            <stop offset="0%" stopColor={pal.specular} />
            <stop offset="45%" stopColor={pal.fill} />
            <stop offset="100%" stopColor={pal.extrudeWall} />
          </radialGradient>
        </defs>
        {/* Shadow */}
        <ellipse cx="32" cy="58" rx="18" ry="4" fill="rgba(0,0,0,0.35)" />
        {/* Stem */}
        <path d="M32 30 L32 45" stroke="#15803d" strokeWidth="5" strokeLinecap="round" />
        {/* Terracotta pot */}
        <path
          d="M21 43 L43 43 L40 56 Q32 58 24 56 Z"
          fill="#c2410c"
          stroke="#431407"
          strokeWidth="2.5"
        />
        <rect x="19" y="39" width="26" height="6" rx="3" fill="#ea580c" stroke="#431407" strokeWidth="2.4" />
        {/* 5 glossy petals in box colour */}
        {[0, 72, 144, 216, 288].map((deg) => {
          const rad = ((deg - 90) * Math.PI) / 180;
          const px = 32 + Math.cos(rad) * 12;
          const py = 21 + Math.sin(rad) * 12;
          return (
            <circle
              key={deg}
              cx={px}
              cy={py}
              r="9.5"
              fill={`url(#${gradId})`}
              stroke={outlineColor}
              strokeWidth={strokeW}
            />
          );
        })}
        {/* Cute flower face center */}
        <circle cx="32" cy="21" r="8.5" fill="#ffd426" stroke="#713f12" strokeWidth="2.2" />
        <circle cx="29.5" cy="20" r="1.4" fill="#1e1b18" />
        <circle cx="34.5" cy="20" r="1.4" fill="#1e1b18" />
        <path d="M29.5 23.2 Q32 25.2 34.5 23.2" stroke="#713f12" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </svg>
    );
  }

  if (variant === 'nanobots') {
    // Glossy coloured chibi 3D nanobot
    return (
      <svg viewBox="0 0 64 64" className="vinyl-svg" aria-hidden="true">
        <defs>
          <radialGradient id={gradId} cx="30%" cy="25%" r="72%">
            <stop offset="0%" stopColor={pal.specular} />
            <stop offset="48%" stopColor={pal.fill} />
            <stop offset="100%" stopColor={pal.extrudeWall} />
          </radialGradient>
        </defs>
        <ellipse cx="32" cy="58" rx="19" ry="4" fill="rgba(0,0,0,0.38)" />
        {/* Antenna */}
        <line x1="32" y1="14" x2="32" y2="6" stroke={outlineColor} strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="32" cy="6" r="3.5" fill="#ffd426" stroke="#191630" strokeWidth="2" />
        {/* Stubby feet */}
        <rect x="20" y="48" width="9" height="9" rx="4" fill={pal.shade} stroke={outlineColor} strokeWidth="2.4" />
        <rect x="35" y="48" width="9" height="9" rx="4" fill={pal.shade} stroke={outlineColor} strokeWidth="2.4" />
        {/* Chibi vinyl chassis */}
        <rect
          x="13"
          y="14"
          width="38"
          height="36"
          rx="14"
          fill={`url(#${gradId})`}
          stroke={outlineColor}
          strokeWidth={strokeW}
        />
        {/* Visor */}
        <rect x="19" y="21" width="26" height="14" rx="7" fill="#0f172a" />
        <circle cx="26" cy="28" r="3.4" fill={blocked ? '#f59e0b' : '#38bdf8'} />
        <circle cx="38" cy="28" r="3.4" fill={blocked ? '#f59e0b' : '#38bdf8'} />
        <ellipse cx="23" cy="18" rx="6" ry="2" fill="rgba(255,255,255,0.55)" />
      </svg>
    );
  }

  // Default & 'ants': Plump glossy coloured 3D vinyl Ant figurine (or blaster critter)
  return (
    <svg viewBox="0 0 64 64" className="vinyl-svg" aria-hidden="true">
      <defs>
        <radialGradient id={gradId} cx="32%" cy="26%" r="72%">
          <stop offset="0%" stopColor={pal.specular} />
          <stop offset="48%" stopColor={pal.fill} />
          <stop offset="100%" stopColor={pal.extrudeWall} />
        </radialGradient>
      </defs>
      <ellipse cx="32" cy="58" rx="20" ry="4" fill="rgba(0,0,0,0.36)" />
      {/* Antennae / ears */}
      <path d="M23 15 Q17 6 12 9" stroke={outlineColor} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <path d="M41 15 Q47 6 52 9" stroke={outlineColor} strokeWidth="3.2" fill="none" strokeLinecap="round" />
      <circle cx="12" cy="9" r="3" fill={pal.highlight} stroke="#191630" strokeWidth="1.8" />
      <circle cx="52" cy="9" r="3" fill={pal.highlight} stroke="#191630" strokeWidth="1.8" />
      {/* Stubby toy feet */}
      <ellipse cx="21" cy="53" rx="6.5" ry="4.5" fill={pal.shade} stroke={outlineColor} strokeWidth="2.4" />
      <ellipse cx="43" cy="53" rx="6.5" ry="4.5" fill={pal.shade} stroke={outlineColor} strokeWidth="2.4" />
      {/* Plump 3D torso/abdomen */}
      <rect
        x="14"
        y="26"
        width="36"
        height="27"
        rx="13"
        fill={`url(#${gradId})`}
        stroke={outlineColor}
        strokeWidth={strokeW}
      />
      {/* Plump 3D head */}
      <ellipse
        cx="32"
        cy="24"
        rx="18"
        ry="14"
        fill={`url(#${gradId})`}
        stroke={outlineColor}
        strokeWidth={strokeW}
      />
      {/* Big expressive eyes */}
      <ellipse cx="25" cy="23" rx="4.6" ry="5.4" fill="#ffffff" stroke="#191630" strokeWidth="1.8" />
      <ellipse cx="39" cy="23" rx="4.6" ry="5.4" fill="#ffffff" stroke="#191630" strokeWidth="1.8" />
      <circle cx="25.5" cy="23.5" r="2.3" fill={blocked ? '#b45309' : '#111827'} />
      <circle cx="39.5" cy="23.5" r="2.3" fill={blocked ? '#b45309' : '#111827'} />
      <circle cx="26.3" cy="22" r="0.9" fill="#ffffff" />
      <circle cx="40.3" cy="22" r="0.9" fill="#ffffff" />
      {/* Top specular pill */}
      <ellipse cx="24" cy="14" rx="6" ry="2.2" fill="rgba(255,255,255,0.58)" />
    </svg>
  );
};
