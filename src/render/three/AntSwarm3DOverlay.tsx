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
import {
  buildBalloonMesh,
  buildPopBurstInstance,
  buildQuiverMesh,
  buildStylizedDartInstance,
  createBalloonPopSharedAssets,
  type BalloonPopSharedAssets,
  type PopBurstInstance,
  type StylizedDartInstance,
} from './BalloonPop3D';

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
    let balloonShared: BalloonPopSharedAssets | null = null;
    const activeAnts = new Map<string, ChibiAntInstance>();
    const activeBees = new Map<string, ChibiBeeInstance>();
    const boardFlowers = new Map<string, { group: THREE.Group; color: ColorId; frozen: boolean }>();
    const boardBalloons = new Map<string, { group: THREE.Group; color: ColorId; armored: boolean }>();
    const dockQuivers = new Map<number, { group: THREE.Group; color: ColorId }>();
    const activeDarts = new Map<string, StylizedDartInstance>();
    const activeBursts: PopBurstInstance[] = [];
    const seenPopKeys = new Set<string>();

    let lastW = 0;
    let lastH = 0;
    let lastDpr = 0;
    let lastFrameMs = performance.now();
    let rafId = 0;

    const renderFrame = (rafNow: number) => {
      const state = gameStateRef.current;
      const now = nowOverrideRef.current ?? rafNow;
      const dtSec = Math.min(0.05, Math.max(0.001, (now - lastFrameMs) * 0.001));
      lastFrameMs = now;

      if (state.skin === 'balloons' && !balloonShared) {
        balloonShared = createBalloonPopSharedAssets(renderer);
      }
      scene.environment = state.skin === 'balloons' && balloonShared ? balloonShared.envTex : null;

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
      const { boardX, boardY, cellSize, gridW, nestY } = layout;

      // Sync 3D Tapered Balloons, Carnival Quivers & Flashy Pop Bursts for Balloon Pop mode
      const seenBalloonKeys = new Set<string>();
      const seenQuiverSlots = new Set<number>();
      if (state.skin === 'balloons' && balloonShared) {
        const activeCrates = new Set(
          state.crates.filter((c) => c.hp > 0).map((c) => `${c.row},${c.col}`),
        );
        for (let r = 0; r < state.rows; r++) {
          for (let c = 0; c < state.cols; c++) {
            const key = `${r},${c}`;
            if (activeCrates.has(key)) continue;
            const color = state.grid[r][c];
            if (!color) continue;
            const armored = Boolean(state.iceGrid[r]?.[c]);
            seenBalloonKeys.add(key);

            let entry = boardBalloons.get(key);
            if (!entry || entry.color !== color || entry.armored !== armored) {
              if (entry) scene.remove(entry.group);
              const group = buildBalloonMesh(color, armored, balloonShared);
              entry = { group, color, armored };
              boardBalloons.set(key, entry);
              scene.add(group);
            }
            const bx = boardX + (c + 0.5) * cellSize + juice.shakeOffsetX;
            const by = boardY + (r + 0.5) * cellSize + juice.shakeOffsetY;
            const swayY = Math.sin(now * 0.0024 + c + r) * cellSize * 0.04;
            entry.group.position.set(bx, -(by + swayY), 10);
            entry.group.scale.setScalar(cellSize * 0.92);
            entry.group.rotation.z = Math.sin(now * 0.0018 + r) * 0.05;
          }
        }

        // Dock Carnival Quivers along the lower rail
        for (let si = 0; si < state.slots.length; si++) {
          const sl = state.slots[si];
          if (!sl || sl.remaining <= 0) continue;
          seenQuiverSlots.add(si);
          let qEntry = dockQuivers.get(si);
          if (!qEntry || qEntry.color !== sl.color) {
            if (qEntry) scene.remove(qEntry.group);
            const group = buildQuiverMesh(sl.color, balloonShared);
            qEntry = { group, color: sl.color };
            dockQuivers.set(si, qEntry);
            scene.add(group);
          }
          const qx = boardX + ((si + 0.5) / Math.max(1, state.maxSlots)) * gridW + juice.shakeOffsetX;
          const qy = nestY + 4 + juice.shakeOffsetY;
          qEntry.group.position.set(qx, -qy, 16);
          qEntry.group.scale.setScalar(Math.max(14, cellSize * 1.05));
          qEntry.group.rotation.x = 0.25;
        }

        // Spawn Flashy Pop Bursts on newly popping cells
        const currentPopIds = new Set<string>();
        for (const pc of state.poppingCells) {
          const pk = `${pc.row},${pc.col},${pc.color}`;
          currentPopIds.add(pk);
          if (!seenPopKeys.has(pk)) {
            seenPopKeys.add(pk);
            const burst = buildPopBurstInstance(pc.color, balloonShared);
            const px = boardX + (pc.col + 0.5) * cellSize + juice.shakeOffsetX;
            const py = boardY + (pc.row + 0.5) * cellSize + juice.shakeOffsetY;
            burst.group.position.set(px, -py, 30);
            burst.group.scale.setScalar(cellSize * 1.15);
            scene.add(burst.group);
            activeBursts.push(burst);
          }
        }
        for (const oldKey of seenPopKeys) {
          if (!currentPopIds.has(oldKey)) seenPopKeys.delete(oldKey);
        }
      }
      for (const [key, entry] of boardBalloons.entries()) {
        if (!seenBalloonKeys.has(key)) {
          scene.remove(entry.group);
          boardBalloons.delete(key);
        }
      }
      for (const [si, qEntry] of dockQuivers.entries()) {
        if (!seenQuiverSlots.has(si)) {
          scene.remove(qEntry.group);
          dockQuivers.delete(si);
        }
      }
      for (let i = activeBursts.length - 1; i >= 0; i--) {
        const b = activeBursts[i];
        b.age += dtSec;
        const p = b.age / b.maxAge;
        if (p >= 1) {
          scene.remove(b.group);
          activeBursts.splice(i, 1);
        } else {
          b.update(p);
        }
      }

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

        if (state.skin === 'balloons' && balloonShared) {
          let inst = activeDarts.get(ant.id);
          if (!inst || inst.color !== ant.color) {
            if (inst) scene.remove(inst.root);
            inst = buildStylizedDartInstance(ant.color, true, balloonShared);
            activeDarts.set(ant.id, inst);
            scene.add(inst.root);
          }
          inst.root.position.set(ax, -ay, 28);
          inst.root.scale.setScalar(Math.max(12, cellSize * 0.95));
          inst.root.rotation.z = -angle - Math.PI / 2;
          inst.bodySpin.rotation.y = now * 0.0045;
          inst.updateSparkles(now * 0.001);
        } else if (state.skin === 'bees') {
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
      for (const [id, inst] of activeDarts.entries()) {
        if (!seenCollectorIds.has(id) || state.skin !== 'balloons') {
          scene.remove(inst.root);
          activeDarts.delete(id);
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
      for (const inst of activeDarts.values()) scene.remove(inst.root);
      for (const entry of boardFlowers.values()) scene.remove(entry.group);
      for (const entry of boardBalloons.values()) scene.remove(entry.group);
      for (const q of dockQuivers.values()) scene.remove(q.group);
      for (const b of activeBursts) scene.remove(b.group);
      activeAnts.clear();
      activeBees.clear();
      activeDarts.clear();
      boardFlowers.clear();
      boardBalloons.clear();
      dockQuivers.clear();
      activeBursts.length = 0;
      antShared.dispose();
      beeShared.dispose();
      balloonShared?.dispose();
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
