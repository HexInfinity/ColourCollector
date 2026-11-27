# ColourCollector — 5-Engine Redesign & Game Feel Backlog

> Living architectural reference & implementation tracker stored inside `c:\AI\Games\colour-collector\docs\`.

## Architectural Consolidation (5 Core Engines)
1. **Engine 1 — Colony Swarm** (`swarm`): Unified Exposed-Node Collector with themes `Ant Colony` (Perimeter), `Nano Swarm` (8-Way), and `Honeycomb Bees` (Flowers).
2. **Engine 2 — Balloon Pop** (`balloons`): Front-to-Back Lane Shooter.
3. **Engine 3 — 3D Container Sort** (`sorter`): Unified Constrained-Buffer Stack Sorter with material styles `Nuts & Bolts` and `Liquid 3D`.
4. **Engine 4 — Loop Blaster** (`loop`): Orbital Conveyor Track Shooter.
5. **Engine 5 — Belt Triage** (`conveyor`): Moving Belt & Multi-Lane Truck Sorter.

## Difficulty Multipliers
- **Relaxed:** `0.8×` Points — `6` recessed dock wells, no crates/ice/links.
- **Standard:** `1.0×` Points — `5` recessed dock wells, progressive linked pairs, embedded numbered crates (Lv 3+).
- **Master:** `1.5×` Points — `4` recessed dock wells, linked pairs, embedded crates, frozen 2-hit tiles.

---

## Backlog by Phase

### Phase A — Shared Toy-3D / Juice Core, 5-Engine Hub & Flagship Engine #1 (`Colony Swarm`)
- [x] Store living plan & backlog in `docs/FIVE_ENGINE_REDESIGN_PLAN.md`
- [x] Load `Fredoka` display font in `index.html`
- [x] Externalize shared design tokens (`src/styles/toy-tokens.css`) & candy-gloss palette (`src/render/palette.ts`)
- [x] Consolidate `types.ts` & `storage.ts` into `EngineId` + themes + `DifficultyTier` (preserving saved levels & points)
- [x] Upgrade `audio.ts` with 2-octave C-major pentatonic combo scaling + material ASMR timbres (`playIceCrack`, `playCrateBreak`, `playBlocked`, `playSlotClear`)
- [x] Create `src/render/juice.ts` (`hitstop`, damped micro-shake, radial shockwave rings)
- [x] Create `src/render/toy3d.ts` with offscreen sprite caching (2.5D extruded voxel cubes, diorama board tray, crates, frozen ice shells, glossy 3D ants/nanobots/yellow-black bumblebees, and plump 3D vinyl dispenser figurines)
- [x] Build reusable `src/components/shared/GameShell.tsx` & `src/components/shared/DockTray.tsx` (recessed dark socket wells, danger pulse at `maxSlots - 1`, `🔒` blocked badges)
- [x] Upgrade `SupplyQueue.tsx` with 3D vinyl dispensers & rope/bar connectors
- [x] Rebuild `HomeScreen.tsx` as the 5-Engine World Hub with inline theme selectors + *Relaxed / Standard / Master* tier selector (removing vertical stripe artifact & dead gap)
- [x] Upgrade `exposure.ts`, `pathfinding.ts`, `levels.ts`, `engine.ts`, and `BoardCanvas.tsx` for Flagship `Colony Swarm` (2.5D painter's-order voxel extrusion, embedded numbered crates, frozen tiles, deterministic 3-tier solvability, anti-clumping spacing)
- [x] Pass `typecheck`, Vitest *Relaxed / Standard / Master* solvability suite (`tests/phaseA.test.ts`), production `build`, and `390×844` visual verification

### Phase B — Engine #4 (`Loop Blaster`) & Engine #2 (`Balloon Pop`)
- [x] Migrate `LoopShooterGame` onto shared `GameShell` + `DockTray` + `SupplyQueue` + 2.5D `toy3d.ts` voxels & molded purple orbital track
- [x] Upgrade `LoopShooterGame` critters to recoiling plump 3D vinyl pigs/blasters (`draw3DLoopShooter`), add breakable directional edge shields (`edgeShields`) & Master 2-hit armored tiles
- [x] Upgrade `Balloon Pop` with 3D swiveling/recoiling dock turrets (`draw3DTurretOnRail`), jostling 3D glossy & metallic balloons (`draw3DBalloon`), feathered motion-trailed darts, and Rope-Anchor cloud blockers
- [x] Verify Phase B at `390×844`

### Phase C — Engine #3 (`3D Container Sort`) & Engine #5 (`Belt Triage`)
- [x] Migrate `NutsBoltsGame` & `LiquidSortGame` onto shared `GameShell`, symmetric multi-row workshop/alchemy shelves (`splitIntoBalancedRows`), helical nut spin, true coordinate-travelling tilted flask pour + rising foam meniscus, and padlocked Master buffer bolts/tubes
- [x] Overhaul `conveyorEngine` & `ConveyorSortGame` onto `GameShell` + `DockTray` overflow holding sockets, dense 88-cube clustered belt river, fixed truck colour manifests, belt-cluster tapping, magnetic suction, and left-side underpass exit tunnel
- [x] Verify Phase C at `390×844`

### Phase D — Tactile 3D Upgrade (Pilot First: `Nuts & Bolts` via Three.js)
> **Reference Principle:** Flat 2D procedural Canvas/SVG approximations fail to match the tactile 3D lighting, beveled facets, specular highlights, and embossed surface detail of the target reference art (`docs/planned-reference-art/04_nuts_bolts_target.jpg`). **Nuts & Bolts** served as the **Pilot Mode** (signed off) using real-time **Three.js** PBR 3D geometry & studio lighting against `04_nuts_bolts_target.jpg` before rolling out to the remaining modes.

- [x] **Pilot Mode (`Nuts & Bolts` — Signed Off ✅):** Replaced flat 2D SVG bolts/nuts with reusable Three.js CNC-chamfered creased hex nut geometry (`src/render/three/HexNut3D.ts`), Sobel normal-mapped debossed vector icons, vertex-AO threaded steel `LatheGeometry` shafts + brushed washers (`src/render/three/BoltHardware3D.ts`, isolated `setHardwareEnvMap`), calibrated 4-tier solid glossy metallic PBR shading + `scene.environmentIntensity = 0.08`, Option 1 / Option B Nyquist-safe helical turn & `115ms` multi-nut sequential relay, raised camera clearance (`CAMERA_TOP_CLEARANCE_Y = 9.01`), and delayed win popup (`src/render/three/NutsBoltsStage3D.tsx`, `src/components/NutsBoltsGame.tsx`; `sortEngine.ts` untouched)

| Mode | Planned Target Reference |
| :--- | :--- |
| **Ant Colony (Signed Off ✅)** | ![Ant Colony Target](./planned-reference-art/01_ant_colony_target.jpg) |
| **Colour Cargo (Signed Off ✅)** *(renamed from Belt Triage)* | ![Colour Cargo Target](./planned-reference-art/02_colour_cargo_target.jpg) |
| **Balloon Pop (Darts) (Signed Off ✅)** | ![Balloon Pop Darts Target](./planned-reference-art/03_balloon_pop_darts_target.jpg) |
| **Nuts & Bolts (Signed Off ✅)** | ![Nuts & Bolts Target](./planned-reference-art/04_nuts_bolts_target.jpg) |
| **Loop Blaster (Cannons) (Signed Off ✅)** | ![Loop Blaster Cannons Target](./planned-reference-art/05_loop_blaster_cannons_target.jpg) |
| **Nano Swarm** *(Next)* | ![Nano Swarm Target](./planned-reference-art/06_nano_swarm_target.png) |
| **Honeycomb Bees (Signed Off ✅)** | ![Honeycomb Bees Target](./planned-reference-art/07_honeycomb_bees_target.png) |
| **Liquid 3D** | ![Liquid 3D Target](./planned-reference-art/08_liquid_3d_target.png) |

- [ ] **Colony Swarm (`Ants` / `Nano` / `Bees`):** Colour-match all 3 ant body segments & chibi nanobot chassis/legs to `TOY_PALETTE[carryColor]`; add flower-colour pollen collar to bumblebees & soften dark flower petal rims
- [ ] **Colour Cargo (`Conveyor` rename from `Belt Triage`):** Replace `getOvalPoint` with exact arclength `getStadiumTrackPoint` matching `roundRect(..., 56)`, render dense tumbled belt granules packing into flush truck packages, remove stray outer ticks
- [ ] **Balloon Pop:** Replace horned robot dispenser icons and lollipop rail dots with 3D Carnival Dart Quivers & steel-tipped brass-barrel 4-fin darts
- [ ] **Liquid 3D:** Tactile 3D glass tubes/flasks (~82% fill height, glossy fluid meniscus/slosh, and selection rim aura)
- [ ] **Loop Blaster:** Replace piggy queue icons & clipped track circles with unified chunky 3D wheeled toy cannons in widened unclipped orbital groove
- [ ] Re-verify `npx vitest run`, `npx tsc --noEmit; npm run build`, and `390×844` screenshots across all 8 modes

