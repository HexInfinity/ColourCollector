import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { SortContainer, SortItem } from '../../game/sortEngine';
import type { ColorId } from '../../game/types';
import {
  createBoltShaftMesh,
  createLockedStubAssembly,
  createWasherBaseGroup,
  setHardwareEnvMap,
  SHAFT_HEIGHT,
  WASHER_HEIGHT,
  WASHER_RADIUS,
} from './BoltHardware3D';
import {
  createHexNutMesh,
  NUT_HEIGHT,
  NUT_STACK_STEP,
  type NutIconId,
} from './HexNut3D';

/** Deep-saturated palette sampled from 04_nuts_bolts_target.jpg (each hue shifted if needed for 390x844 distinctness) */
export const NUTS_COLOR_MAP: Record<ColorId, { hex: string; icon: NutIconId }> = {
  red: { hex: '#c8241e', icon: 'sun' }, // R1C1 deep candy red
  orange: { hex: '#de630b', icon: 'bolt' }, // burnished tangerine
  yellow: { hex: '#d69b06', icon: 'heart' }, // R1C2 deep rich gold
  green: { hex: '#229630', icon: 'clover' }, // R1C3 deep emerald (no neon)
  cyan: { hex: '#1fb2e6', icon: 'diamond' }, // R2C1 bright sky cerulean
  blue: { hex: '#1652c8', icon: 'crown' }, // R1C4 deep royal cobalt
  purple: { hex: '#7b2fd4', icon: 'moon' }, // royal amethyst
  pink: { hex: '#e64aa8', icon: 'sparkCrown' }, // R2C2 magenta-pink
  brown: { hex: '#7e3f18', icon: 'drop' }, // warm dark bronze
  peach: { hex: '#0d9480', icon: 'star' }, // deep jade-teal (shifted away from red/crimson for 390x844 separation)
  dark: { hex: '#372a58', icon: 'spade' },
  white: { hex: '#cbd5e1', icon: 'snowflake' },
};

const MYSTERY_SLATE_HEX = '#546775';
const LOCKED_CAP_HEX = '#372a58';

/** Exact height constants governing camera clearance above row 0 */
export const LIFT_CLEAR_Y = SHAFT_HEIGHT + 0.8 * NUT_HEIGHT; // 6.26 + 1.072 = 7.332 (0.402 above shaft tip)
export const THREAD_ENGAGE_Y = SHAFT_HEIGHT + 0.52 * NUT_HEIGHT; // 6.26 + 0.697 = 6.957 (lead-in swoop enters top thread)
export const ARC_BOOST = 0.24; // max center Y <= 7.572, max top nut rim <= 8.242
export const CAMERA_TOP_CLEARANCE_Y = SHAFT_HEIGHT + 2.75; // 9.010 (+0.768 above max rim)

export interface NutsBoltsStage3DProps {
  sessionKey: number;
  containers: SortContainer[];
  selectedIdx: number | null;
  hint: { fromIdx: number; toIdx: number } | null;
  extraAdded: boolean;
  extraDisabled: boolean;
  fastSpeed: boolean;
  hideExtraStub?: boolean;
  onBoltClick: (idx: number) => void;
  onExtraBoltClick: () => void;
}

interface HitRect {
  key: string;
  idx: number | 'extra';
  left: number;
  top: number;
  width: number;
  height: number;
  ariaLabel: string;
  locked: boolean;
  selected: boolean;
  disabled?: boolean;
}

type NutAnimPhase =
  | 'rest'
  | 'select_lift'
  | 'select_hold'
  | 'select_return'
  | 'transfer'
  | 'squash';

interface NutAnimState {
  id: string;
  mesh: THREE.Group;
  appearanceKey: string;
  boltIdx: number;
  slotIdx: number;
  restX: number;
  restY: number;
  restZ: number;
  curX: number;
  curY: number;
  curZ: number;
  curRotY: number;
  phase: NutAnimPhase;
  liftProgress: number;
  transferProgress: number;
  squashProgress: number;
  selectStartY: number;
  selectTargetY: number;
  selectStartRotY: number;
  startX: number;
  startY: number;
  startZ: number;
  startRotY: number;
  unscrewDur: number;
  swoopDur: number;
  screwDur: number;
  totalDur: number;
  transferElapsed: number;
  transferDelay: number;
}

interface BoltSlotLayout {
  idx: number;
  row: number;
  col: number;
  x: number;
  z: number;
}

/** Splits containers into rows matching 04_nuts_bolts_target.jpg (5x5 for 10, 4x3 for 7, 3x4 for 12). */
function computeBoltRows(count: number): number[] {
  if (count <= 5) return [count];
  if (count <= 10) {
    const top = Math.ceil(count / 2);
    return [top, count - top];
  }
  const rows = 3;
  const base = Math.floor(count / rows);
  const rem = count % rows;
  return [
    base + (0 < rem ? 1 : 0),
    base + (1 < rem ? 1 : 0),
    base + (2 < rem ? 1 : 0),
  ];
}

function createHaloRingMesh(hexColor: number, radius: number): THREE.Mesh {
  const geo = new THREE.RingGeometry(radius * 0.96, radius * 1.16, 48);
  const mat = new THREE.MeshBasicMaterial({
    color: hexColor,
    transparent: true,
    opacity: 0.9,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = 0.015;
  return m;
}

function disposeNutGroup(group: THREE.Group): void {
  // Geometries & materials in HexNut3D are shared caches; only detach from parent.
  group.removeFromParent();
}

export const NutsBoltsStage3D: React.FC<NutsBoltsStage3DProps> = ({
  sessionKey,
  containers,
  selectedIdx,
  hint,
  extraAdded,
  extraDisabled,
  fastSpeed,
  hideExtraStub = false,
  onBoltClick,
  onExtraBoltClick,
}) => {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hitRects, setHitRects] = useState<HitRect[]>([]);

  const propsRef = useRef({
    sessionKey,
    containers,
    selectedIdx,
    hint,
    extraAdded,
    extraDisabled,
    fastSpeed,
    hideExtraStub,
  });
  propsRef.current = {
    sessionKey,
    containers,
    selectedIdx,
    hint,
    extraAdded,
    extraDisabled,
    fastSpeed,
    hideExtraStub,
  };

  const syncLayoutAndStateRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const host = hostRef.current;
    const canvas = canvasRef.current;
    if (!host || !canvas) return;

    const renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      alpha: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    renderer.setPixelRatio(Math.min(2.5, window.devicePixelRatio || 1));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.NeutralToneMapping;
    renderer.toneMappingExposure = 0.92;

    const scene = new THREE.Scene();

    // Studio IBL environment calibrated low so key/top/rim directional lights drive crisp 4-tier face contrast
    const pmrem = new THREE.PMREMGenerator(renderer);
    const roomEnv = new RoomEnvironment();
    const envRT = pmrem.fromScene(roomEnv, 0.04);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.08;
    setHardwareEnvMap(envRT.texture);
    roomEnv.dispose();
    pmrem.dispose();

    // 4-tier studio light rig: bright top crown > left/center facets > ~45% darker right facet > dark lower seams
    const hemi = new THREE.HemisphereLight(0xdce6ff, 0x05030d, 0.22);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xfffaf0, 2.35);
    keyLight.position.set(-2.2, 8.2, 6.8);
    scene.add(keyLight);

    const topLight = new THREE.DirectionalLight(0xffffff, 1.55);
    topLight.position.set(-1.8, 14.5, 1.2);
    scene.add(topLight);

    const fillLight = new THREE.DirectionalLight(0x7c98f8, 0.04);
    fillLight.position.set(5.0, 1.8, 4.5);
    scene.add(fillLight);

    const rimLight = new THREE.DirectionalLight(0xe0e7ff, 0.75);
    rimLight.position.set(4.8, 4.2, -9.2);
    scene.add(rimLight);

    const pitchRad = (26.5 * Math.PI) / 180;
    const camera = new THREE.OrthographicCamera(-7, 7, 9, -9, 0.5, 160);

    const hardwareGroup = new THREE.Group();
    const nutsGroup = new THREE.Group();
    const halosGroup = new THREE.Group();
    scene.add(hardwareGroup);
    scene.add(nutsGroup);
    scene.add(halosGroup);

    let boltLayouts: BoltSlotLayout[] = [];
    let extraPos: { x: number; z: number } | null = null;
    const nutAnims = new Map<string, NutAnimState>();
    const boltBases: THREE.Group[] = [];
    const haloPool: { mesh: THREE.Mesh; idx: number }[] = [];
    let extraStubGroup: THREE.Group | null = null;
    let lastSessionKey = propsRef.current.sessionKey;

    let stageCenterX = 0;
    let stageCenterY = 3.0;
    let stageCenterZ = 0;
    let worldSpanX = 14.5;
    let worldSpanY = 17.5;
    let viewW = 360;
    let viewH = 540;

    const updateCameraAndHitRects = () => {
      const rect = host.getBoundingClientRect();
      viewW = Math.max(200, Math.floor(rect.width));
      viewH = Math.max(260, Math.floor(rect.height));
      renderer.setSize(viewW, viewH, false);

      const aspect = viewW / viewH;
      const dist = 42;
      camera.position.set(
        stageCenterX,
        stageCenterY + dist * Math.sin(pitchRad),
        stageCenterZ + dist * Math.cos(pitchRad),
      );
      camera.lookAt(stageCenterX, stageCenterY, stageCenterZ);

      const halfHFromW = (worldSpanX * 0.5) / aspect;
      const halfH = Math.max(worldSpanY * 0.5, halfHFromW);
      const halfW = halfH * aspect;
      camera.left = -halfW;
      camera.right = halfW;
      camera.top = halfH;
      camera.bottom = -halfH;
      camera.updateProjectionMatrix();

      const cur = propsRef.current;
      const nextHits: HitRect[] = [];
      const vMin = new THREE.Vector3();
      const vMax = new THREE.Vector3();

      for (const layout of boltLayouts) {
        const c = cur.containers[layout.idx];
        if (!c) continue;
        const padX = WASHER_RADIUS * 1.12;
        const topY = c.locked ? WASHER_HEIGHT + NUT_HEIGHT + 0.5 : SHAFT_HEIGHT + 1.35;
        vMin.set(layout.x - padX, -0.1, layout.z + WASHER_RADIUS * 0.55).project(camera);
        vMax.set(layout.x + padX, topY, layout.z - WASHER_RADIUS * 0.55).project(camera);

        const left = Math.min(vMin.x, vMax.x);
        const right = Math.max(vMin.x, vMax.x);
        const top = Math.min(-vMax.y, -vMin.y);
        const bottom = Math.max(-vMax.y, -vMin.y);

        const pxL = (left * 0.5 + 0.5) * viewW;
        const pxR = (right * 0.5 + 0.5) * viewW;
        const pxT = (top * 0.5 + 0.5) * viewH;
        const pxB = (bottom * 0.5 + 0.5) * viewH;

        const nutCount = c.items.length;
        const unlockColorName = c.unlockColor ?? 'key';
        nextHits.push({
          key: `bolt_${c.id}`,
          idx: layout.idx,
          left: pxL,
          top: pxT,
          width: Math.max(36, pxR - pxL),
          height: Math.max(54, pxB - pxT),
          locked: Boolean(c.locked),
          selected: cur.selectedIdx === layout.idx,
          ariaLabel: c.locked
            ? `Locked bolt — complete ${unlockColorName} stack to unlock`
            : `Bolt with ${nutCount} ${nutCount === 1 ? 'nut' : 'nuts'}`,
        });
      }

      if (extraPos) {
        const padX = WASHER_RADIUS * 1.25;
        vMin.set(extraPos.x - padX, -0.15, extraPos.z + WASHER_RADIUS * 0.7).project(camera);
        vMax
          .set(
            extraPos.x + padX,
            WASHER_HEIGHT + NUT_HEIGHT + 0.35,
            extraPos.z - WASHER_RADIUS * 0.7,
          )
          .project(camera);
        const pxL = (Math.min(vMin.x, vMax.x) * 0.5 + 0.5) * viewW;
        const pxR = (Math.max(vMin.x, vMax.x) * 0.5 + 0.5) * viewW;
        const pxT = (Math.min(-vMax.y, -vMin.y) * 0.5 + 0.5) * viewH;
        const pxB = (Math.max(-vMax.y, -vMin.y) * 0.5 + 0.5) * viewH;
        nextHits.push({
          key: 'extra_stub',
          idx: 'extra',
          left: pxL,
          top: pxT,
          width: Math.max(44, pxR - pxL),
          height: Math.max(44, pxB - pxT),
          locked: false,
          selected: false,
          disabled: cur.extraDisabled,
          ariaLabel: 'Add extra bolt',
        });
      }

      setHitRects(nextHits);
    };

    const syncSceneState = () => {
      const cur = propsRef.current;

      // Reset all active nut tweens cleanly on replay or level switch
      if (cur.sessionKey !== lastSessionKey) {
        lastSessionKey = cur.sessionKey;
        for (const entry of nutAnims.values()) {
          disposeNutGroup(entry.mesh);
        }
        nutAnims.clear();
      }

      const list = cur.containers;
      const rowCounts = computeBoltRows(list.length);
      const maxCols = Math.max(...rowCounts, 1);
      const rowCount = rowCounts.length;

      const colPitch = maxCols >= 5 ? 2.74 : 2.86;
      const rowPitchZ = rowCount >= 3 ? 13.8 : 16.0;

      for (const b of boltBases) hardwareGroup.remove(b);
      boltBases.length = 0;
      for (const h of haloPool) {
        halosGroup.remove(h.mesh);
        (h.mesh.geometry as THREE.BufferGeometry).dispose();
        (h.mesh.material as THREE.Material).dispose();
      }
      haloPool.length = 0;
      if (extraStubGroup) {
        hardwareGroup.remove(extraStubGroup);
        extraStubGroup = null;
      }

      boltLayouts = [];
      let cursor = 0;
      const totalDepthSpan = (rowCount - 1) * rowPitchZ;

      for (let r = 0; r < rowCount; r++) {
        const colsInRow = rowCounts[r];
        const z = -totalDepthSpan * 0.5 + r * rowPitchZ;
        for (let c = 0; c < colsInRow; c++) {
          const x = (c - (colsInRow - 1) * 0.5) * colPitch;
          boltLayouts.push({ idx: cursor, row: r, col: c, x, z });
          cursor++;
        }
      }

      const showBottomRightStub =
        !cur.hideExtraStub && !cur.extraAdded && !list.some((b) => b.locked);

      if (showBottomRightStub) {
        const rightMostX = (maxCols - 1) * 0.5 * colPitch;
        const lastRowZ = totalDepthSpan * 0.5;
        extraPos = { x: rightMostX, z: lastRowZ + 5.6 };
      } else {
        extraPos = null;
      }

      // Compute camera framing bounds with headroom >= CAMERA_TOP_CLEARANCE_Y (9.01)
      const maxWidth = (maxCols - 1) * colPitch + WASHER_RADIUS * 2;
      worldSpanX = maxWidth + 1.35;

      const sinP = Math.sin(pitchRad);
      const cosP = Math.cos(pitchRad);
      let minProjY = Infinity;
      let maxProjY = -Infinity;

      for (const l of boltLayouts) {
        const baseProjY = -l.z * sinP;
        const topProjY = CAMERA_TOP_CLEARANCE_Y * cosP - l.z * sinP;
        minProjY = Math.min(minProjY, baseProjY - WASHER_RADIUS * sinP * 0.85);
        maxProjY = Math.max(maxProjY, topProjY);
      }
      if (extraPos) {
        const stubBotY = -extraPos.z * sinP - WASHER_RADIUS * sinP * 0.85;
        minProjY = Math.min(minProjY, stubBotY);
      }
      if (!Number.isFinite(minProjY)) {
        minProjY = -4;
        maxProjY = 10;
      }

      worldSpanY = Math.max(13.2, maxProjY - minProjY + 1.1);
      const midProjY = (minProjY + maxProjY) * 0.5;
      stageCenterX = 0;
      stageCenterY = midProjY / cosP;
      stageCenterZ = 0;

      for (const l of boltLayouts) {
        const c = list[l.idx];
        const solved =
          !c.locked &&
          c.items.length === c.capacity &&
          c.items.every((it) => !it.mystery && it.color === c.items[0].color);

        if (c.locked) {
          const lockPal = c.unlockColor ? NUTS_COLOR_MAP[c.unlockColor] : null;
          const lockedGroup = createLockedStubAssembly(
            LOCKED_CAP_HEX,
            lockPal ? lockPal.icon : 'none',
          );
          lockedGroup.position.set(l.x, 0, l.z);
          hardwareGroup.add(lockedGroup);
          boltBases.push(lockedGroup);
        } else {
          const boltGroup = createWasherBaseGroup();
          boltGroup.add(createBoltShaftMesh());
          boltGroup.position.set(l.x, 0, l.z);
          hardwareGroup.add(boltGroup);
          boltBases.push(boltGroup);
        }

        let haloColor: number | null = null;
        if (cur.hint?.fromIdx === l.idx) haloColor = 0xfde047;
        else if (cur.hint?.toIdx === l.idx) haloColor = 0x4ade80;
        else if (solved) haloColor = 0x22c55e;
        else if (cur.selectedIdx === l.idx) haloColor = 0x38bdf8;

        if (haloColor !== null) {
          const halo = createHaloRingMesh(haloColor, WASHER_RADIUS * 1.08);
          halo.position.set(l.x, 0.015, l.z);
          halosGroup.add(halo);
          haloPool.push({ mesh: halo, idx: l.idx });
        }
      }

      if (extraPos) {
        extraStubGroup = createLockedStubAssembly(LOCKED_CAP_HEX, 'none');
        extraStubGroup.position.set(extraPos.x, 0, extraPos.z);
        hardwareGroup.add(extraStubGroup);
      }

      // Sync active nuts and collect cross-bolt transfers so topmost nut departs first
      const activeIds = new Set<string>();
      const pendingTransfers: {
        entry: NutAnimState;
        bi: number;
        si: number;
        restX: number;
        restY: number;
        restZ: number;
      }[] = [];

      for (let bi = 0; bi < list.length; bi++) {
        const c = list[bi];
        if (c.locked) continue;
        const pos = boltLayouts[bi];
        if (!pos) continue;

        for (let si = 0; si < c.items.length; si++) {
          const item: SortItem = c.items[si];
          activeIds.add(item.id);
          const pal = NUTS_COLOR_MAP[item.color];
          const colorHex = item.mystery ? MYSTERY_SLATE_HEX : pal.hex;
          const icon: NutIconId = item.mystery ? 'question' : pal.icon;
          const appearanceKey = `${colorHex}_${icon}_${item.mystery ? 'm' : 's'}`;
          const restY = WASHER_HEIGHT + si * NUT_STACK_STEP + NUT_HEIGHT * 0.5 - 0.01;
          // Option 1 (matches reference video): Tap 1 lifts only the single topmost nut
          const shouldSelect =
            cur.selectedIdx === bi && si === c.items.length - 1;

          const existing = nutAnims.get(item.id);
          if (existing) {
            // If mystery flipped revealed, rebuild nut mesh smoothly in-place
            if (existing.appearanceKey !== appearanceKey) {
              disposeNutGroup(existing.mesh);
              const fresh = createHexNutMesh({
                color: colorHex,
                icon,
                mystery: item.mystery,
              });
              fresh.position.set(existing.curX, existing.curY, existing.curZ);
              fresh.rotation.y = existing.curRotY;
              fresh.scale.copy(existing.mesh.scale);
              nutsGroup.add(fresh);
              existing.mesh = fresh;
              existing.appearanceKey = appearanceKey;
            }

            if (existing.boltIdx !== bi) {
              // Moved to another bolt -> schedule unified single continuous motion
              pendingTransfers.push({
                entry: existing,
                bi,
                si,
                restX: pos.x,
                restY,
                restZ: pos.z,
              });
            } else {
              // Stayed on same bolt -> handle selection lift or reverse return cleanly
              existing.slotIdx = si;
              existing.restX = pos.x;
              existing.restY = restY;
              existing.restZ = pos.z;

              if (shouldSelect) {
                if (
                  existing.phase !== 'select_lift' &&
                  existing.phase !== 'select_hold'
                ) {
                  existing.phase = 'select_lift';
                  existing.liftProgress = 0;
                  existing.transferProgress = 0;
                  existing.transferElapsed = 0;
                  existing.squashProgress = 0;
                  existing.mesh.scale.set(1, 1, 1);
                  existing.selectStartY = existing.curY;
                  existing.selectTargetY = LIFT_CLEAR_Y;
                  existing.selectStartRotY = existing.curRotY;
                } else {
                  existing.selectTargetY = LIFT_CLEAR_Y;
                }
              } else if (
                existing.phase === 'select_lift' ||
                existing.phase === 'select_hold'
              ) {
                // Reverse exact lift back down to restY
                const heldAtTop = existing.phase === 'select_hold';
                existing.phase = 'select_return';
                existing.liftProgress = 0;
                existing.transferProgress = 0;
                existing.transferElapsed = 0;
                existing.squashProgress = 0;
                existing.mesh.scale.set(1, 1, 1);
                existing.selectStartY = existing.curY;
                existing.selectTargetY = restY;
                existing.selectStartRotY = heldAtTop ? Math.PI * 2 : existing.curRotY;
              }
            }
          } else {
            const mesh = createHexNutMesh({
              color: colorHex,
              icon,
              mystery: item.mystery,
            });
            mesh.position.set(pos.x, restY, pos.z);
            nutsGroup.add(mesh);
            nutAnims.set(item.id, {
              id: item.id,
              mesh,
              appearanceKey,
              boltIdx: bi,
              slotIdx: si,
              restX: pos.x,
              restY,
              restZ: pos.z,
              curX: pos.x,
              curY: restY,
              curZ: pos.z,
              curRotY: 0,
              phase: 'rest',
              liftProgress: 0,
              transferProgress: 0,
              squashProgress: 0,
              selectStartY: restY,
              selectTargetY: restY,
              selectStartRotY: 0,
              startX: pos.x,
              startY: restY,
              startZ: pos.z,
              startRotY: 0,
              unscrewDur: 0,
              swoopDur: 0.175,
              screwDur: 0.24,
              totalDur: 0.415,
              transferElapsed: 0,
              transferDelay: 0,
            });
          }
        }
      }

      // Launch transferred nuts in descending Y order (lifted top nut departs at 0ms, relayed nuts follow at 115ms)
      pendingTransfers.sort((a, b) => b.entry.curY - a.entry.curY);
      pendingTransfers.forEach((tr, order) => {
        const e = tr.entry;
        e.boltIdx = tr.bi;
        e.slotIdx = tr.si;
        e.restX = tr.restX;
        e.restY = tr.restY;
        e.restZ = tr.restZ;

        // Explicitly reset all motion counters & squash scale together
        e.phase = 'transfer';
        e.liftProgress = 0;
        e.transferProgress = 0;
        e.transferElapsed = 0;
        e.squashProgress = 0;
        e.mesh.scale.set(1, 1, 1);

        e.startX = e.curX;
        e.startY = e.curY;
        e.startZ = e.curZ;
        e.startRotY = e.curRotY;

        const climbDist = Math.max(0, LIFT_CLEAR_Y - e.startY);
        const minUnscrew = e.startRotY > 0.01 ? 0.08 : 0.22;
        e.unscrewDur =
          climbDist <= 0.08
            ? 0
            : Math.max(
                minUnscrew,
                Math.min(0.26, 0.26 * (climbDist / Math.max(0.5, LIFT_CLEAR_Y - 0.9))),
              );
        e.swoopDur = 0.175;
        e.screwDur =
          0.215 +
          0.065 *
            Math.max(
              0,
              Math.min(1, (THREAD_ENGAGE_Y - tr.restY) / Math.max(0.5, THREAD_ENGAGE_Y - 0.9)),
            );
        e.totalDur = e.unscrewDur + e.swoopDur + e.screwDur;
        e.transferDelay = order * 0.115;
      });

      for (const [id, entry] of nutAnims.entries()) {
        if (!activeIds.has(id)) {
          disposeNutGroup(entry.mesh);
          nutAnims.delete(id);
        }
      }

      updateCameraAndHitRects();
      renderer.render(scene, camera);
    };

    syncLayoutAndStateRef.current = syncSceneState;
    syncSceneState();

    const resizeObs = new ResizeObserver(() => {
      updateCameraAndHitRects();
      renderer.render(scene, camera);
    });
    resizeObs.observe(host);

    let rafId = 0;
    let lastTime = performance.now();

    const animate = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      const cur = propsRef.current;
      const speedMult = cur.fastSpeed ? 1.85 : 1.0;

      for (const entry of nutAnims.values()) {
        if (entry.phase === 'select_lift') {
          entry.liftProgress = Math.min(1, entry.liftProgress + dt * 3.5 * speedMult);
          const p = entry.liftProgress;
          const easeY = 1 - Math.pow(1 - p, 2.2);
          const easeR = 0.4 * p + 0.6 * (p * p * (3 - 2 * p));
          entry.curX = entry.restX;
          entry.curZ = entry.restZ;
          entry.curY =
            entry.selectStartY + (entry.selectTargetY - entry.selectStartY) * easeY;
          entry.curRotY =
            entry.selectStartRotY + (Math.PI * 2 - entry.selectStartRotY) * easeR;
          entry.mesh.scale.set(1, 1, 1);

          if (entry.liftProgress >= 1) {
            entry.phase = 'select_hold';
            entry.curY = entry.selectTargetY;
            entry.curRotY = 0;
          }
        } else if (entry.phase === 'select_hold') {
          entry.curX = entry.restX;
          entry.curZ = entry.restZ;
          entry.curY = entry.selectTargetY;
          entry.curRotY = 0;
          entry.mesh.scale.set(1, 1, 1);
        } else if (entry.phase === 'select_return') {
          entry.liftProgress = Math.min(1, entry.liftProgress + dt * 3.5 * speedMult);
          const p = entry.liftProgress;
          const easeY = 1 - Math.pow(1 - p, 2.2);
          const easeR = 0.4 * p + 0.6 * (p * p * (3 - 2 * p));
          entry.curX = entry.restX;
          entry.curZ = entry.restZ;
          entry.curY =
            entry.selectStartY + (entry.restY - entry.selectStartY) * easeY;
          entry.curRotY = entry.selectStartRotY * (1 - easeR);
          entry.mesh.scale.set(1, 1, 1);

          if (entry.liftProgress >= 1) {
            entry.phase = 'rest';
            entry.liftProgress = 0;
            entry.curY = entry.restY;
            entry.curRotY = 0;
          }
        } else if (entry.phase === 'transfer') {
          if (entry.transferDelay > 0) {
            entry.transferDelay = Math.max(0, entry.transferDelay - dt * speedMult);
          } else {
            entry.transferElapsed = Math.min(
              entry.totalDur,
              entry.transferElapsed + dt * speedMult,
            );
            entry.transferProgress =
              entry.totalDur > 0 ? Math.min(1, entry.transferElapsed / entry.totalDur) : 1;
            const tSec = entry.transferElapsed;

            if (entry.unscrewDur > 0 && tSec < entry.unscrewDur) {
              // Sequential source unscrew for 2nd+ relayed nuts (or fast-tapped mid-lift nuts)
              const u = tSec / entry.unscrewDur;
              const easeY = 1 - Math.pow(1 - u, 2.0);
              const easeR = 0.45 * u + 0.55 * (u * u * (3 - 2 * u));
              entry.curX = entry.startX;
              entry.curZ = entry.startZ;
              entry.curY = entry.startY + (LIFT_CLEAR_Y - entry.startY) * easeY;
              entry.curRotY =
                entry.startRotY + (Math.PI * 2 - entry.startRotY) * easeR;
            } else if (tSec < entry.unscrewDur + entry.swoopDur) {
              // Continuous diagonal lead-in swoop into THREAD_ENGAGE_Y with zero pause
              const u = (tSec - entry.unscrewDur) / entry.swoopDur;
              const s = u * u * (3 - 2 * u);
              const swoopStartY = entry.unscrewDur > 0 ? LIFT_CLEAR_Y : entry.startY;
              entry.curX = entry.startX + (entry.restX - entry.startX) * s;
              entry.curZ = entry.startZ + (entry.restZ - entry.startZ) * s;
              entry.curY =
                swoopStartY +
                (THREAD_ENGAGE_Y - swoopStartY) * (u * u) +
                Math.sin(u * Math.PI) * ARC_BOOST * (1 - 0.35 * u);
              const rotFrac = 0.38 * (0.45 * u + 0.55 * u * u);
              entry.curRotY = -rotFrac * Math.PI * 2;
            } else {
              // Shaft-coupled helical screw-down finishing cleanly at rotY = 0
              const u = Math.min(
                1,
                (tSec - entry.unscrewDur - entry.swoopDur) /
                  Math.max(0.01, entry.screwDur),
              );
              const w = 0.55 * u + 0.45 * (1 - Math.pow(1 - u, 2.2));
              entry.curX = entry.restX;
              entry.curZ = entry.restZ;
              entry.curY = THREAD_ENGAGE_Y + (entry.restY - THREAD_ENGAGE_Y) * w;
              entry.curRotY = -(0.38 + 0.62 * w) * Math.PI * 2;
            }

            if (entry.transferProgress >= 1) {
              entry.phase = 'squash';
              entry.transferProgress = 0;
              entry.transferElapsed = 0;
              entry.liftProgress = 0;
              entry.squashProgress = 0;
              entry.curX = entry.restX;
              entry.curY = entry.restY;
              entry.curZ = entry.restZ;
              entry.curRotY = 0;
            }
          }
        } else if (entry.phase === 'squash') {
          entry.squashProgress = Math.min(
            1,
            entry.squashProgress + dt * 7.8 * speedMult,
          );
          const u = entry.squashProgress;
          const sy = 1 - 0.12 * Math.sin(u * Math.PI) * (1 - 0.35 * u);
          const sxz = 1 / Math.sqrt(sy);
          entry.mesh.scale.set(sxz, sy, sxz);
          entry.curX = entry.restX;
          entry.curY = entry.restY - NUT_HEIGHT * 0.5 * (1 - sy);
          entry.curZ = entry.restZ;
          entry.curRotY = 0;

          if (entry.squashProgress >= 1) {
            entry.phase = 'rest';
            entry.squashProgress = 0;
            entry.mesh.scale.set(1, 1, 1);
            entry.curY = entry.restY;
          }
        } else {
          entry.curX = entry.restX;
          entry.curY = entry.restY;
          entry.curZ = entry.restZ;
          entry.curRotY = 0;
          entry.mesh.scale.set(1, 1, 1);
        }

        entry.mesh.position.set(entry.curX, entry.curY, entry.curZ);
        entry.mesh.rotation.y = entry.curRotY;
      }

      for (const h of haloPool) {
        const mat = h.mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = 0.65 + 0.3 * Math.sin(now * 0.007);
      }

      renderer.render(scene, camera);
      rafId = requestAnimationFrame(animate);
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObs.disconnect();
      syncLayoutAndStateRef.current = null;
      setHardwareEnvMap(null);
      envRT.dispose();
      for (const h of haloPool) {
        (h.mesh.geometry as THREE.BufferGeometry).dispose();
        (h.mesh.material as THREE.Material).dispose();
      }
      renderer.dispose();
    };
  }, []);

  useEffect(() => {
    syncLayoutAndStateRef.current?.();
  }, [
    sessionKey,
    containers,
    selectedIdx,
    hint,
    extraAdded,
    extraDisabled,
    fastSpeed,
    hideExtraStub,
  ]);

  return (
    <div ref={hostRef} className="bolts-3d-host">
      <canvas ref={canvasRef} className="bolts-3d-canvas" />
      <div className="bolts-hit-layer">
        {hitRects.map((hr) => (
          <button
            key={hr.key}
            type="button"
            className={`bolt-hit-overlay ${hr.selected ? 'selected' : ''} ${
              hr.locked ? 'is-locked' : ''
            }`}
            style={{
              left: `${hr.left}px`,
              top: `${hr.top}px`,
              width: `${hr.width}px`,
              height: `${hr.height}px`,
            }}
            disabled={hr.disabled}
            aria-label={hr.ariaLabel}
            onClick={() => {
              if (hr.idx === 'extra') onExtraBoltClick();
              else onBoltClick(hr.idx);
            }}
          />
        ))}
      </div>
    </div>
  );
};
