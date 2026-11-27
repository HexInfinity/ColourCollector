import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { samplePath } from '../../game/pathfinding';
import type { GameState } from '../../game/types';
import { computeBoardLayout } from '../boardLayout';
import { JuiceController } from '../juice';
import {
  applyChibiWalkPose,
  buildChibiAntInstance,
  createChibiAntSharedAssets,
  type ChibiAntInstance,
} from './ChibiAnt3D';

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
 * rendering 3D Chibi Vinyl Ants (`1.0w × 2.0l` board cubes) on top of the board & S-trails.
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

    // Studio lighting matching the candy-gloss vinyl look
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

    const shared = createChibiAntSharedAssets();
    const activeAnts = new Map<string, ChibiAntInstance>();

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

      const seenIds = new Set<string>();
      for (const ant of state.ants) {
        seenIds.add(ant.id);
        let inst = activeAnts.get(ant.id);
        if (!inst || inst.color !== ant.color) {
          if (inst) {
            scene.remove(inst.tiltGroup);
          }
          inst = buildChibiAntInstance(ant.color, shared);
          activeAnts.set(ant.id, inst);
          scene.add(inst.tiltGroup);
        }

        let gx: number;
        let gy: number;
        let angle: number;
        let isWalking = true;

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
          isWalking = false;
        } else {
          const pt = samplePath(ant.path, ant.progress);
          gx = pt.x;
          gy = pt.y;
          angle = pt.angle;
        }

        const latPx = ant.lateralOffset * cellSize;
        const ax = boardX + gx * cellSize - Math.sin(angle) * latPx + juice.shakeOffsetX;
        const ay = boardY + gy * cellSize + Math.cos(angle) * latPx + juice.shakeOffsetY;

        inst.tiltGroup.position.set(ax, -ay, 20);
        inst.tiltGroup.scale.setScalar(cellSize);
        inst.headingGroup.rotation.y = Math.PI / 2 - angle;
        inst.carriedCube.visible = ant.phase === 'returning';

        const walkPhase = isWalking ? now * 0.013 : 0;
        applyChibiWalkPose(inst, walkPhase, isWalking);
      }

      for (const [id, inst] of activeAnts.entries()) {
        if (!seenIds.has(id)) {
          scene.remove(inst.tiltGroup);
          activeAnts.delete(id);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      for (const inst of activeAnts.values()) {
        scene.remove(inst.tiltGroup);
      }
      activeAnts.clear();
      shared.dispose();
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
