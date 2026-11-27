import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { samplePath } from '../../game/pathfinding';
import type { ColorId, GameState } from '../../game/types';
import { computeBoardLayout } from '../boardLayout';
import { JuiceController } from '../juice';
import {
  applyChibiWalkPose,
  buildChibiAntInstance,
  createChibiAntSharedAssets,
  type ChibiAntInstance,
} from './ChibiAnt3D';
import {
  applyChibiBeeFlight,
  buildChibiBeeInstance,
  buildChibiFlowerMesh,
  createChibiBeeSharedAssets,
  type ChibiBeeInstance,
} from './ChibiBee3D';

interface AntSwarm3DOverlayProps {
  gameState: GameState;
  juice: JuiceController;
  nowOverride?: number;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Transparent WebGL Three.js overlay aligned 1:1 to BoardCanvas's CSS pixel layout,
 * rendering 3D Chibi Vinyl Ants (`ants`) and 3D Chibi Vinyl Bees + Glossy Flowers (`bees`).
 */
export const AntSwarm3DOverlay: React.FC<AntSwarm3DOverlayProps> = ({
  gameState,
  juice,
  nowOverride,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameStateRef = useRef<GameState>(gameState);
  gameStateRef.current = gameState;
  const nowOverrideRef = useRef<number | undefined>(nowOverride);
  nowOverrideRef.current = nowOverride;

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, 320, 0, -320, -400, 400);
    camera.position.set(0, 0, 150);

    const hemiLight = new THREE.HemisphereLight('#d8d4ff', '#26213d', 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#ffffff', 2.15);
    keyLight.position.set(-0.55, 0.78, 1.0);
    scene.add(keyLight);

    const coolRim = new THREE.DirectionalLight('#7dd3fc', 1.15);
    coolRim.position.set(0.85, -0.45, 0.35);
    scene.add(coolRim);

    const warmRim = new THREE.DirectionalLight('#fde047', 0.65);
    warmRim.position.set(-0.8, -0.6, 0.25);
    scene.add(warmRim);

    const antShared = createChibiAntSharedAssets();
    const beeShared = createChibiBeeSharedAssets();
    const activeAnts = new Map<string, ChibiAntInstance>();
    const activeBees = new Map<string, ChibiBeeInstance>();
    const boardFlowers = new Map<string, { group: THREE.Group; color: ColorId; frozen: boolean }>();

    let lastW = 0;
    let lastH = 0;
    let lastDpr = 0;
    let rafId = 0;

    const renderFrame = (rafNow: number) => {
      const state = gameStateRef.current;
      const now = nowOverrideRef.current ?? rafNow;

      const dpr = Math.min(2.5, window.devicePixelRatio || 1);
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(200, Math.floor(rect.width));
      const cssH = Math.max(200, Math.floor(rect.height));

      if (cssW !== lastW || cssH !== lastH || dpr !== lastDpr) {
        lastW = cssW;
        lastH = cssH;
        lastDpr = dpr;
        renderer.setPixelRatio(dpr);
        renderer.setSize(cssW, cssH, false);
        camera.left = 0;
        camera.right = cssW;
        camera.top = 0;
        camera.bottom = -cssH;
        camera.updateProjectionMatrix();
      }

      const layout = computeBoardLayout(cssW, cssH, state.rows, state.cols, state.skin);
      const { boardX, boardY, cellSize } = layout;

      // Sync 3D Glossy Flowers for Honeycomb Bees mode
      const seenFlowerKeys = new Set<string>();
      if (state.skin === 'bees') {
        const activeCrates = new Set(
          state.crates.filter((c) => c.hp > 0).map((c) => `${c.row},${c.col}`),
        );
        for (let r = 0; r < state.rows; r++) {
          for (let c = 0; c < state.cols; c++) {
            const key = `${r},${c}`;
            if (activeCrates.has(key)) continue;
            const color = state.grid[r][c];
            if (!color) continue;
            const frozen = Boolean(state.iceGrid[r]?.[c]);
            seenFlowerKeys.add(key);

            let entry = boardFlowers.get(key);
            if (!entry || entry.color !== color || entry.frozen !== frozen) {
              if (entry) scene.remove(entry.group);
              const group = buildChibiFlowerMesh(color, frozen, beeShared);
              entry = { group, color, frozen };
              boardFlowers.set(key, entry);
              scene.add(group);
            }
            const fx = boardX + (c + 0.5) * cellSize + juice.shakeOffsetX;
            const fy = boardY + (r + 0.5) * cellSize + juice.shakeOffsetY;
            entry.group.position.set(fx, -fy, 6);
            entry.group.scale.setScalar(cellSize);
          }
        }
      }
      for (const [key, entry] of boardFlowers.entries()) {
        if (!seenFlowerKeys.has(key)) {
          scene.remove(entry.group);
          boardFlowers.delete(key);
        }
      }

      const seenCollectorIds = new Set<string>();
      for (const ant of state.ants) {
        seenCollectorIds.add(ant.id);
        let gx: number;
        let gy: number;
        let angle: number;
        let isMoving = true;

        if (ant.phase === 'collecting') {
          const lastWp = ant.path[ant.path.length - 1] ?? {
            x: ant.targetCol + 0.5,
            y: ant.targetRow + 0.5,
          };
          const tx = ant.targetCol + 0.5;
          const ty = ant.targetRow + 0.5;
          gx = lerp(lastWp.x, tx, 0.35);
          gy = lerp(lastWp.y, ty, 0.35);
          angle = Math.atan2(ty - lastWp.y, tx - lastWp.x);
          isMoving = false;
        } else {
          const pt = samplePath(ant.path, ant.progress);
          gx = pt.x;
          gy = pt.y;
          angle = pt.angle;
        }

        const latPx = ant.lateralOffset * cellSize;
        const ax = boardX + gx * cellSize - Math.sin(angle) * latPx + juice.shakeOffsetX;
        const ay = boardY + gy * cellSize + Math.cos(angle) * latPx + juice.shakeOffsetY;

        if (state.skin === 'bees') {
          let inst = activeBees.get(ant.id);
          if (!inst || inst.color !== ant.color) {
            if (inst) scene.remove(inst.tiltGroup);
            inst = buildChibiBeeInstance(ant.color, beeShared);
            activeBees.set(ant.id, inst);
            scene.add(inst.tiltGroup);
          }
          inst.tiltGroup.position.set(ax, -ay, 26);
          inst.tiltGroup.scale.setScalar(cellSize);
          inst.headingGroup.rotation.y = Math.PI / 2 - angle;
          inst.pollenCollar.visible = ant.phase === 'returning';
          applyChibiBeeFlight(inst, now * 0.001, isMoving);
        } else if (state.skin === 'ants') {
          let inst = activeAnts.get(ant.id);
          if (!inst || inst.color !== ant.color) {
            if (inst) scene.remove(inst.tiltGroup);
            inst = buildChibiAntInstance(ant.color, antShared);
            activeAnts.set(ant.id, inst);
            scene.add(inst.tiltGroup);
          }
          inst.tiltGroup.position.set(ax, -ay, 20);
          inst.tiltGroup.scale.setScalar(cellSize);
          inst.headingGroup.rotation.y = Math.PI / 2 - angle;
          inst.carriedCube.visible = ant.phase === 'returning';
          applyChibiWalkPose(inst, isMoving ? now * 0.013 : 0, isMoving);
        }
      }

      for (const [id, inst] of activeAnts.entries()) {
        if (!seenCollectorIds.has(id) || state.skin !== 'ants') {
          scene.remove(inst.tiltGroup);
          activeAnts.delete(id);
        }
      }
      for (const [id, inst] of activeBees.entries()) {
        if (!seenCollectorIds.has(id) || state.skin !== 'bees') {
          scene.remove(inst.tiltGroup);
          activeBees.delete(id);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      for (const inst of activeAnts.values()) scene.remove(inst.tiltGroup);
      for (const inst of activeBees.values()) scene.remove(inst.tiltGroup);
      for (const entry of boardFlowers.values()) scene.remove(entry.group);
      activeAnts.clear();
      activeBees.clear();
      boardFlowers.clear();
      antShared.dispose();
      beeShared.dispose();
      renderer.dispose();
    };
  }, [juice]);

  return (
    <canvas
      ref={canvasRef}
      className="board-canvas"
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
      }}
      aria-hidden="true"
    />
  );
};
