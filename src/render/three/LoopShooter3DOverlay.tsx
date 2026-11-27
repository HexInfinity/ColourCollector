import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { getShooterLoopGeometry, type LoopGameState } from '../../game/loopEngine';
import type { ColorId } from '../../game/types';
import { JuiceController } from '../juice';
import { TOY_PALETTE } from '../palette';
import {
  applyLoopCannonPose,
  buildLoopCannonInstance,
  buildLoopMuzzlePuff,
  createLoopCannonSharedAssets,
  updateLoopCannonColor,
  type LoopCannonInstance,
  type LoopMuzzlePuff,
} from './LoopCannon3D';

export interface LoopBoardLayout {
  cellSize: number;
  gridW: number;
  gridH: number;
  boardX: number;
  boardY: number;
  trackMarginPx: number;
}

export function computeLoopBoardLayout(
  cssW: number,
  cssH: number,
  rows: number,
  cols: number,
): LoopBoardLayout {
  // Widened orbital track padding so 1.15 * cellSize cannons sit centered in the groove without clipping
  const trackPad = Math.max(44, Math.round(Math.min(cssW, cssH) * 0.145));
  const cellSize = Math.max(
    5,
    Math.floor(Math.min((cssW - trackPad * 2) / cols, (cssH - trackPad * 2) / rows)),
  );
  const gridW = cellSize * cols;
  const gridH = cellSize * rows;
  const boardX = Math.floor((cssW - gridW) / 2);
  const boardY = Math.floor((cssH - gridH) / 2);
  const trackMarginPx = Math.round(cellSize * 1.15);
  return { cellSize, gridW, gridH, boardX, boardY, trackMarginPx };
}

interface LoopShooter3DOverlayProps {
  gameStateRef: React.MutableRefObject<LoopGameState>;
  juice: JuiceController;
}

export const LoopShooter3DOverlay: React.FC<LoopShooter3DOverlayProps> = ({
  gameStateRef,
  juice,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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
    renderer.toneMappingExposure = 1.14;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(0, 320, 0, -320, -400, 400);
    camera.position.set(0, 0, 150);

    const assets = createLoopCannonSharedAssets(renderer);
    scene.environment = assets.envTex;

    const hemiLight = new THREE.HemisphereLight('#e0d7ff', '#1b1636', 1.0);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fffaf0', 2.1);
    keyLight.position.set(-0.55, 0.78, 1.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#67e8f9', 1.15);
    rimLight.position.set(0.75, -0.45, 0.6);
    scene.add(rimLight);

    const cannonMap = new Map<string, LoopCannonInstance>();
    const orbMap = new Map<string, { mesh: THREE.Mesh; mat: THREE.MeshPhysicalMaterial }>();
    const seenProjIds = new Set<string>();
    const activePuffs: LoopMuzzlePuff[] = [];

    let lastTime = performance.now();
    let wheelSpin = 0;
    let rafId = 0;

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, Math.max(0.001, (now - lastTime) / 1000));
      lastTime = now;
      wheelSpin += dt * 3.2;

      const state = gameStateRef.current;
      const rect = canvas.getBoundingClientRect();
      const cssW = Math.max(200, Math.floor(rect.width));
      const cssH = Math.max(200, Math.floor(rect.height));
      const dpr = Math.min(2.5, window.devicePixelRatio || 1);

      if (
        canvas.width !== Math.floor(cssW * dpr) ||
        canvas.height !== Math.floor(cssH * dpr)
      ) {
        renderer.setPixelRatio(dpr);
        renderer.setSize(cssW, cssH, false);
      }

      camera.left = 0;
      camera.right = cssW;
      camera.top = 0;
      camera.bottom = -cssH;
      camera.position.set(-juice.shakeOffsetX, juice.shakeOffsetY, 150);
      camera.updateProjectionMatrix();

      const { cellSize, boardX, boardY } = computeLoopBoardLayout(
        cssW,
        cssH,
        state.rows,
        state.cols,
      );

      // 1. Sync orbital 3D vinyl cannons
      const activeCannonIds = new Set<string>();
      for (const shooter of state.conveyorShooters) {
        activeCannonIds.add(shooter.id);
        let inst = cannonMap.get(shooter.id);
        if (!inst) {
          inst = buildLoopCannonInstance(assets, shooter.color, shooter.ammo);
          cannonMap.set(shooter.id, inst);
          scene.add(inst.root);
        } else {
          updateLoopCannonColor(assets, inst, shooter.color);
        }

        const geo = getShooterLoopGeometry(shooter.loopPos, state.rows, state.cols);
        const cx = boardX + geo.x * cellSize;
        const cy = boardY + geo.y * cellSize;
        applyLoopCannonPose(
          assets,
          inst,
          cx,
          cy,
          geo.angle,
          shooter.ammo,
          shooter.recoil ?? 0,
          wheelSpin,
          cellSize,
        );
      }

      for (const [id, inst] of cannonMap.entries()) {
        if (!activeCannonIds.has(id)) {
          scene.remove(inst.root);
          inst.dispose();
          cannonMap.delete(id);
        }
      }

      // 2. Sync 3D glossy candy orb projectiles + muzzle puffs
      const activeOrbIds = new Set<string>();
      for (const proj of state.projectiles) {
        activeOrbIds.add(proj.id);
        const sx = boardX + proj.fromX * cellSize;
        const sy = boardY + proj.fromY * cellSize;
        const tx = boardX + (proj.targetCol + 0.5) * cellSize;
        const ty = boardY + (proj.targetRow + 0.5) * cellSize;

        if (!seenProjIds.has(proj.id)) {
          seenProjIds.add(proj.id);
          const puff = buildLoopMuzzlePuff(assets, proj.id, sx, sy, tx, ty);
          scene.add(puff.group);
          activePuffs.push(puff);
        }

        let orbEntry = orbMap.get(proj.id);
        if (!orbEntry) {
          const pal = TOY_PALETTE[proj.color as ColorId];
          const mat = new THREE.MeshPhysicalMaterial({
            color: new THREE.Color(pal.fill),
            emissive: new THREE.Color(pal.fill),
            emissiveIntensity: 0.32,
            roughness: 0.14,
            clearcoat: 1.0,
          });
          const mesh = new THREE.Mesh(assets.orbGeo, mat);
          orbEntry = { mesh, mat };
          orbMap.set(proj.id, orbEntry);
          scene.add(mesh);
        }

        const px = sx + (tx - sx) * proj.progress;
        const py = sy + (ty - sy) * proj.progress;
        const arcZ = 40 + Math.sin(proj.progress * Math.PI) * cellSize * 0.45;
        orbEntry.mesh.position.set(px, -py, arcZ);
        orbEntry.mesh.scale.setScalar(Math.max(18, cellSize * 1.1));
      }

      for (const [id, entry] of orbMap.entries()) {
        if (!activeOrbIds.has(id)) {
          scene.remove(entry.mesh);
          entry.mat.dispose();
          orbMap.delete(id);
        }
      }

      if (seenProjIds.size > 160 && state.projectiles.length === 0) {
        seenProjIds.clear();
      }

      // 3. Update active muzzle puffs
      for (let i = activePuffs.length - 1; i >= 0; i--) {
        const pf = activePuffs[i];
        pf.age += dt;
        const u = Math.min(1, pf.age / pf.duration);
        pf.flashMat.opacity = Math.max(0, 1 - u * 4.2);
        const fScale = 26 + u * 36;
        pf.flash.scale.set(fScale, fScale, 1);
        pf.puffMat.opacity = Math.max(0, 0.82 * (1 - u * 1.35));
        for (const p of pf.puffs) {
          p.mesh.position.addScaledVector(p.vel, dt);
          p.mesh.scale.setScalar(Math.max(0.1, 22 * (1 - u)));
        }
        if (u >= 1) {
          scene.remove(pf.group);
          pf.flashMat.dispose();
          pf.puffMat.dispose();
          activePuffs.splice(i, 1);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderFrame);
    };

    rafId = requestAnimationFrame(renderFrame);

    return () => {
      cancelAnimationFrame(rafId);
      for (const inst of cannonMap.values()) {
        scene.remove(inst.root);
        inst.dispose();
      }
      cannonMap.clear();
      for (const entry of orbMap.values()) {
        scene.remove(entry.mesh);
        entry.mat.dispose();
      }
      orbMap.clear();
      for (const pf of activePuffs) {
        scene.remove(pf.group);
        pf.flashMat.dispose();
        pf.puffMat.dispose();
      }
      activePuffs.length = 0;
      assets.dispose();
      renderer.dispose();
    };
  }, [gameStateRef, juice]);

  return (
    <canvas
      ref={canvasRef}
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
        zIndex: 4,
      }}
    />
  );
};
