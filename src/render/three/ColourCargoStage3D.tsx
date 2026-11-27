import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  getExposedCargoBayIndex,
  getTruckBayWorldCenter,
  isCargoTruckSorted,
  sampleCargoBeltPoint,
  type CargoLoopShape,
  type ColourCargoState,
} from '../../game/colourCargoEngine';
import type { ColorId } from '../../game/types';
import { TOY_PALETTE } from '../palette';

interface ColourCargoStage3DProps {
  gameStateRef: React.MutableRefObject<ColourCargoState>;
  onTruckClick: (truckIdx: number) => void;
}

function createRoundedRectShape(w: number, h: number, r: number): THREE.Shape {
  const shape = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  shape.moveTo(x + r, y);
  shape.lineTo(x + w - r, y);
  shape.quadraticCurveTo(x + w, y, x + w, y + r);
  shape.lineTo(x + w, y + h - r);
  shape.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  shape.lineTo(x + r, y + h);
  shape.quadraticCurveTo(x, y + h, x, y + h - r);
  shape.lineTo(x, y + r);
  shape.quadraticCurveTo(x, y, x + r, y);
  return shape;
}

function buildStudioEnv(renderer: THREE.WebGLRenderer): THREE.Texture {
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envScene = new THREE.Scene();
  envScene.background = new THREE.Color('#130f26');

  const sCanvas = document.createElement('canvas');
  sCanvas.width = 128;
  sCanvas.height = 128;
  const sCtx = sCanvas.getContext('2d')!;
  const rGrad = sCtx.createRadialGradient(64, 64, 8, 64, 64, 60);
  rGrad.addColorStop(0.0, 'rgba(255,255,255,1.0)');
  rGrad.addColorStop(0.65, 'rgba(255,252,240,0.85)');
  rGrad.addColorStop(1.0, 'rgba(255,255,255,0)');
  sCtx.fillStyle = rGrad;
  sCtx.fillRect(0, 0, 128, 128);
  const softboxTex = new THREE.CanvasTexture(sCanvas);
  softboxTex.colorSpace = THREE.SRGBColorSpace;

  const panels: Array<{ geo: THREE.PlaneGeometry; mat: THREE.MeshBasicMaterial }> = [];
  const addSoftbox = (color: string, intensity: number, w: number, h: number, pos: THREE.Vector3) => {
    const geo = new THREE.PlaneGeometry(w, h);
    const mat = new THREE.MeshBasicMaterial({
      map: softboxTex,
      color: new THREE.Color(color).multiplyScalar(intensity),
      transparent: true,
      side: THREE.DoubleSide,
    });
    const panel = new THREE.Mesh(geo, mat);
    panel.position.copy(pos);
    panel.lookAt(0, 0, 0);
    envScene.add(panel);
    panels.push({ geo, mat });
  };

  addSoftbox('#ffffff', 4.5, 9.5, 9.5, new THREE.Vector3(-3.5, 8.8, 5.5));
  addSoftbox('#fff5d6', 3.3, 7.5, 7.5, new THREE.Vector3(6.5, 6.5, 4.5));
  addSoftbox('#c4b5fd', 3.4, 12.0, 4.0, new THREE.Vector3(0, 4.0, -8.8));

  const rt = pmrem.fromScene(envScene, 0.03);
  pmrem.dispose();
  softboxTex.dispose();
  panels.forEach((p) => {
    p.geo.dispose();
    p.mat.dispose();
  });
  return rt.texture;
}

export const ColourCargoStage3D: React.FC<ColourCargoStage3DProps> = ({
  gameStateRef,
  onTruckClick,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const onTruckClickRef = useRef(onTruckClick);
  onTruckClickRef.current = onTruckClick;

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#16112d');

    const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 80);
    camera.position.set(0, 14.8, 4.2);
    camera.lookAt(0, 0, 0.1);

    const renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.1;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(renderer.domElement);

    const envTex = buildStudioEnv(renderer);
    scene.environment = envTex;

    scene.add(new THREE.HemisphereLight('#e0d7ff', '#16122b', 0.95));
    const keyLight = new THREE.DirectionalLight('#fffaf0', 2.05);
    keyLight.position.set(-4.5, 11.0, 5.5);
    keyLight.castShadow = true;
    scene.add(keyLight);

    // Shared geometries & materials
    const spanSliceGeos: Record<number, RoundedBoxGeometry> = {
      1: new RoundedBoxGeometry(0.49, 0.46, 0.8, 3, 0.08),
      2: new RoundedBoxGeometry(1.05, 0.46, 0.8, 3, 0.08),
      3: new RoundedBoxGeometry(1.61, 0.46, 0.8, 3, 0.08),
      4: new RoundedBoxGeometry(2.17, 0.46, 0.8, 3, 0.08),
    };
    const spanOutlineGeos: Record<number, RoundedBoxGeometry> = {
      1: new RoundedBoxGeometry(0.54, 0.48, 0.85, 3, 0.09),
      2: new RoundedBoxGeometry(1.1, 0.48, 0.85, 3, 0.09),
      3: new RoundedBoxGeometry(1.66, 0.48, 0.85, 3, 0.09),
      4: new RoundedBoxGeometry(2.22, 0.48, 0.85, 3, 0.09),
    };
    const outlineMat = new THREE.MeshBasicMaterial({ color: '#ffffff', side: THREE.BackSide });
    const beadGeo = new THREE.SphereGeometry(0.105, 12, 10);
    beadGeo.scale(1.04, 0.88, 1.04);

    const colorMats = new Map<ColorId, THREE.MeshPhysicalMaterial>();
    const getColorMat = (c: ColorId) => {
      let m = colorMats.get(c);
      if (!m) {
        m = new THREE.MeshPhysicalMaterial({
          color: new THREE.Color(TOY_PALETTE[c].fill),
          roughness: 0.16,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        });
        colorMats.set(c, m);
      }
      return m;
    };

    const rimMat = new THREE.MeshPhysicalMaterial({ color: '#8b46b8', roughness: 0.28, clearcoat: 0.72 });
    const beltBedMat = new THREE.MeshStandardMaterial({ color: '#1d1438', roughness: 0.78 });
    const pitMat = new THREE.MeshPhysicalMaterial({ color: '#271c4a', roughness: 0.45, clearcoat: 0.35 });
    const bedMat = new THREE.MeshPhysicalMaterial({ color: '#a78bfa', roughness: 0.26, clearcoat: 0.72 });
    const bedFloorMat = new THREE.MeshStandardMaterial({ color: '#3b1c7a', roughness: 0.72 });
    const wheelMat = new THREE.MeshPhysicalMaterial({ color: '#2e254d', roughness: 0.36, clearcoat: 0.35 });
    const hubMat = new THREE.MeshPhysicalMaterial({ color: '#cbd5e1', metalness: 0.78, roughness: 0.22 });
    const glassMat = new THREE.MeshPhysicalMaterial({ color: '#1e293b', roughness: 0.12, clearcoat: 1.0 });

    const cabBodyGeo = new RoundedBoxGeometry(0.76, 0.66, 0.96, 3, 0.14);
    const hoodGeo = new RoundedBoxGeometry(0.38, 0.4, 0.88, 3, 0.1);
    const windGeo = new RoundedBoxGeometry(0.1, 0.3, 0.76, 2, 0.03);
    const bedBaseGeo = new RoundedBoxGeometry(2.44, 0.18, 1.06, 3, 0.06);
    const sideRailGeo = new RoundedBoxGeometry(2.4, 0.28, 0.1, 3, 0.04);
    const endWallGeo = new RoundedBoxGeometry(0.1, 0.28, 1.02, 3, 0.04);
    const floorGeo = new THREE.BoxGeometry(2.24, 0.04, 0.88);
    const wheelGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.14, 18);
    wheelGeo.rotateX(Math.PI / 2);
    const hubGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.16, 12);
    hubGeo.rotateX(Math.PI / 2);

    // Track housing group rebuilt if loopShape changes
    const trackGroup = new THREE.Group();
    scene.add(trackGroup);
    let builtShape: CargoLoopShape | null = null;
    const trackGeos: THREE.BufferGeometry[] = [];

    const rebuildTrackForShape = (shape: CargoLoopShape) => {
      while (trackGroup.children.length) trackGroup.remove(trackGroup.children[0]);
      trackGeos.forEach((g) => g.dispose());
      trackGeos.length = 0;
      builtShape = shape;

      const ow = shape === 'wide-oval' ? 6.55 : 6.2;
      const oh = shape === 'capsule' ? 8.6 : 8.2;
      const ocr = shape === 'capsule' ? 1.85 : shape === 'wide-oval' ? 1.65 : 1.5;

      const outerRimShape = createRoundedRectShape(ow, oh, ocr);
      outerRimShape.holes.push(createRoundedRectShape(ow - 0.5, oh - 0.5, ocr - 0.22));
      const outerRimGeo = new THREE.ExtrudeGeometry(outerRimShape, {
        depth: 0.34,
        bevelEnabled: true,
        bevelThickness: 0.06,
        bevelSize: 0.06,
        bevelSegments: 4,
      });
      outerRimGeo.rotateX(Math.PI / 2);
      outerRimGeo.translate(0, 0.42, 0);
      trackGeos.push(outerRimGeo);
      trackGroup.add(new THREE.Mesh(outerRimGeo, rimMat));

      const iw = ow - 1.75;
      const ih = oh - 1.75;
      const icr = Math.max(0.65, ocr - 0.65);
      const innerRimShape = createRoundedRectShape(iw, ih, icr);
      innerRimShape.holes.push(createRoundedRectShape(iw - 0.4, ih - 0.4, Math.max(0.45, icr - 0.17)));
      const innerRimGeo = new THREE.ExtrudeGeometry(innerRimShape, {
        depth: 0.28,
        bevelEnabled: true,
        bevelThickness: 0.05,
        bevelSize: 0.05,
        bevelSegments: 4,
      });
      innerRimGeo.rotateX(Math.PI / 2);
      innerRimGeo.translate(0, 0.36, 0);
      trackGeos.push(innerRimGeo);
      trackGroup.add(new THREE.Mesh(innerRimGeo, rimMat));

      const bedGeo = new THREE.PlaneGeometry(ow - 0.3, oh - 0.3);
      trackGeos.push(bedGeo);
      const bedMesh = new THREE.Mesh(bedGeo, beltBedMat);
      bedMesh.rotation.x = -Math.PI / 2;
      bedMesh.position.y = 0.14;
      bedMesh.receiveShadow = true;
      trackGroup.add(bedMesh);

      const pitGeo = new THREE.ExtrudeGeometry(
        createRoundedRectShape(iw - 0.4, ih - 0.4, Math.max(0.45, icr - 0.17)),
        { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 3 },
      );
      pitGeo.rotateX(Math.PI / 2);
      pitGeo.translate(0, 0.22, 0);
      trackGeos.push(pitGeo);
      trackGroup.add(new THREE.Mesh(pitGeo, pitMat));
    };

    // Moving dark conveyor slats
    const slatGeo = new THREE.BoxGeometry(0.46, 0.03, 0.08);
    const slatMat = new THREE.MeshStandardMaterial({ color: '#2b1e54', roughness: 0.85 });
    const beltSlats: THREE.Mesh[] = [];
    for (let s = 0; s < 36; s++) {
      const sm = new THREE.Mesh(slatGeo, slatMat);
      scene.add(sm);
      beltSlats.push(sm);
    }

    // Truck visual containers
    const trucksGroup = new THREE.Group();
    scene.add(trucksGroup);
    const truckVisuals = new Map<
      number,
      { root: THREE.Group; cargoGroup: THREE.Group; sig: string; bayOffsets: number[] }
    >();
    const clickableMeshes: THREE.Mesh[] = [];

    const buildTruckVisual = (truckId: number, target: ColorId, zPos: number, scale: number) => {
      const root = new THREE.Group();
      root.scale.setScalar(scale);
      root.position.set(-0.08, 0.27, zPos);

      const cabMat = getColorMat(target);
      const cabBody = new THREE.Mesh(cabBodyGeo, cabMat);
      cabBody.position.set(-1.32, 0.44, 0);
      root.add(cabBody);

      const hood = new THREE.Mesh(hoodGeo, cabMat);
      hood.position.set(-1.7, 0.31, 0);
      root.add(hood);

      const wind = new THREE.Mesh(windGeo, glassMat);
      wind.position.set(-1.66, 0.56, 0);
      root.add(wind);

      const bedBase = new THREE.Mesh(bedBaseGeo, bedMat);
      bedBase.position.set(0.3, 0.21, 0);
      root.add(bedBase);

      [-0.48, 0.48].forEach((rz) => {
        const rail = new THREE.Mesh(sideRailGeo, bedMat);
        rail.position.set(0.3, 0.38, rz);
        root.add(rail);
      });

      [-0.86, 1.46].forEach((dx) => {
        const wall = new THREE.Mesh(endWallGeo, bedMat);
        wall.position.set(dx, 0.38, 0);
        root.add(wall);
      });

      const floor = new THREE.Mesh(floorGeo, bedFloorMat);
      floor.position.set(0.3, 0.31, 0);
      root.add(floor);

      [-1.48, -0.18, 0.94].forEach((wx) => {
        [-0.51, 0.51].forEach((wz) => {
          const wh = new THREE.Mesh(wheelGeo, wheelMat);
          wh.position.set(wx, 0.2, wz);
          root.add(wh);
          const hb = new THREE.Mesh(hubGeo, hubMat);
          hb.position.set(wx, 0.2, wz);
          root.add(hb);
        });
      });

      const cargoGroup = new THREE.Group();
      root.add(cargoGroup);
      trucksGroup.add(root);

      const entry = {
        root,
        cargoGroup,
        sig: '',
        bayOffsets: [-0.54, 0.02, 0.58, 1.14],
      };
      truckVisuals.set(truckId, entry);
      return entry;
    };

    const beadMeshes = new Map<number, THREE.Mesh>();

    // Pointer raycasting for clicking exposed blocks
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const handlePointerDown = (e: PointerEvent) => {
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects(clickableMeshes, false);
      if (hits.length > 0) {
        const tIdx = hits[0].object.userData.truckIdx;
        if (typeof tIdx === 'number') {
          onTruckClickRef.current(tIdx);
        }
      }
    };
    renderer.domElement.addEventListener('pointerdown', handlePointerDown);

    const resize = () => {
      const w = Math.max(180, container.clientWidth);
      const h = Math.max(180, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);

    let rafId = 0;
    const renderLoop = () => {
      const state = gameStateRef.current;

      if (builtShape !== state.loopShape) {
        rebuildTrackForShape(state.loopShape);
      }

      // 1. Update conveyor slats
      for (let s = 0; s < beltSlats.length; s++) {
        const u = (s / beltSlats.length + state.slatOffset) % 1;
        const p0 = sampleCargoBeltPoint(u, 0, state.loopShape);
        const p1 = sampleCargoBeltPoint((u + 0.005) % 1, 0, state.loopShape);
        beltSlats[s].position.set(p0.x, 0.16, p0.z);
        beltSlats[s].rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z) + Math.PI / 2;
      }

      // 2. Sync trucks & merged cargo blocks
      const activeTruckIds = new Set<number>();
      let needsClickableRebuild = false;
      for (const tr of state.trucks) {
        activeTruckIds.add(tr.id);
        const scale = tr.z > 2.1 || tr.z < -2.1 ? 0.72 : 0.8;
        let vis = truckVisuals.get(tr.id);
        if (!vis) {
          vis = buildTruckVisual(tr.id, tr.target, tr.z, scale);
        }
        const sig = `${tr.target}|${tr.bays.map((b) => b.color ?? '_').join(',')}`;
        if (vis.sig !== sig) {
          vis.sig = sig;
          needsClickableRebuild = true;
          while (vis.cargoGroup.children.length) vis.cargoGroup.remove(vis.cargoGroup.children[0]);

          const ex = getExposedCargoBayIndex(tr);
          const sorted = isCargoTruckSorted(tr);
          let i = 0;
          while (i < tr.bays.length) {
            const col = tr.bays[i].color;
            if (!col) {
              i++;
              continue;
            }
            let j = i;
            while (j + 1 < tr.bays.length && tr.bays[j + 1].color === col) j++;
            const span = j - i + 1;
            const mesh = new THREE.Mesh(spanSliceGeos[span], getColorMat(col));
            const cx = (vis.bayOffsets[i] + vis.bayOffsets[j]) * 0.5;
            mesh.position.set(cx, 0.54, 0);
            mesh.userData.truckIdx = tr.id;
            if (j === ex && !sorted) {
              mesh.add(new THREE.Mesh(spanOutlineGeos[span], outlineMat));
              mesh.userData.isExposed = true;
            }
            vis.cargoGroup.add(mesh);
            i = j + 1;
          }
        }
      }
      for (const [id, vis] of truckVisuals.entries()) {
        if (!activeTruckIds.has(id)) {
          trucksGroup.remove(vis.root);
          truckVisuals.delete(id);
          needsClickableRebuild = true;
        }
      }
      if (needsClickableRebuild) {
        clickableMeshes.length = 0;
        for (const vis of truckVisuals.values()) {
          for (const child of vis.cargoGroup.children) {
            if (child instanceof THREE.Mesh && child.userData.isExposed) {
              clickableMeshes.push(child);
            }
          }
        }
      }

      // 3. Sync pour & belt beads
      const seenBeads = new Set<number>();
      for (const p of state.pourStreams) {
        if (p.age < 0) continue;
        seenBeads.add(p.id);
        let m = beadMeshes.get(p.id);
        if (!m) {
          m = new THREE.Mesh(beadGeo, getColorMat(p.color));
          beadMeshes.set(p.id, m);
          scene.add(m);
        }
        const u = Math.min(1, p.age / p.duration);
        const end = sampleCargoBeltPoint(p.targetBeltU, p.lane, state.loopShape);
        m.position.set(
          THREE.MathUtils.lerp(p.fromX, end.x, u),
          THREE.MathUtils.lerp(p.fromY, end.y, u) + Math.sin(u * Math.PI) * 0.85,
          THREE.MathUtils.lerp(p.fromZ, end.z, u),
        );
      }
      for (const f of state.beltFragments) {
        seenBeads.add(f.id);
        let m = beadMeshes.get(f.id);
        if (!m) {
          m = new THREE.Mesh(beadGeo, getColorMat(f.color));
          beadMeshes.set(f.id, m);
          scene.add(m);
        }
        if (f.state === 'belt') {
          const pos = sampleCargoBeltPoint(f.u, f.lane, state.loopShape);
          m.position.set(pos.x, pos.y, pos.z);
        } else {
          const u = Math.min(1, f.age / 0.26);
          const tr = state.trucks[f.targetTruckId!];
          const end = tr ? getTruckBayWorldCenter(tr, f.targetBayIdx!) : { x: 0, y: 0.6, z: 0 };
          m.position.set(
            THREE.MathUtils.lerp(f.startX ?? 0, end.x, u),
            THREE.MathUtils.lerp(f.startY ?? 0.26, end.y, u) + Math.sin(u * Math.PI) * 0.75,
            THREE.MathUtils.lerp(f.startZ ?? 0, end.z, u),
          );
        }
      }
      for (const [id, m] of beadMeshes.entries()) {
        if (!seenBeads.has(id)) {
          scene.remove(m);
          beadMeshes.delete(id);
        }
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(renderLoop);
    };
    rafId = requestAnimationFrame(renderLoop);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', handlePointerDown);
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
      trackGeos.forEach((g) => g.dispose());
      Object.values(spanSliceGeos).forEach((g) => g.dispose());
      Object.values(spanOutlineGeos).forEach((g) => g.dispose());
      outlineMat.dispose();
      beadGeo.dispose();
      colorMats.forEach((m) => m.dispose());
      rimMat.dispose();
      beltBedMat.dispose();
      pitMat.dispose();
      bedMat.dispose();
      bedFloorMat.dispose();
      wheelMat.dispose();
      hubMat.dispose();
      glassMat.dispose();
      cabBodyGeo.dispose();
      hoodGeo.dispose();
      windGeo.dispose();
      bedBaseGeo.dispose();
      sideRailGeo.dispose();
      endWallGeo.dispose();
      floorGeo.dispose();
      wheelGeo.dispose();
      hubGeo.dispose();
      slatGeo.dispose();
      slatMat.dispose();
      envTex.dispose();
      renderer.dispose();
    };
  }, [gameStateRef]);

  return (
    <div
      ref={containerRef}
      style={{
        width: '100%',
        height: '100%',
        position: 'relative',
        cursor: 'pointer',
      }}
    />
  );
};
