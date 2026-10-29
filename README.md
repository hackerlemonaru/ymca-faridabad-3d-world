# JCBUST YMCA Faridabad — 3D Open-World Sandbox

A web-hosted, three.js reconstruction of **J.C. Bose University of Science & Technology, YMCA**
(Sector 6, Faridabad) — the real 20-acre walled campus plus up to 300 m of surrounding city.
It is a **sandbox**: no missions, no quests, no objectives. You walk around.

> **If you are an AI agent picking this up with zero context: read this whole file.**
> Sections 3, 4 and 9 contain the hard-won constraints that will otherwise cost you an
> entire working session to rediscover.

---

## 1. Current status

| Part | Scope | Status |
|---|---|---|
| **1** | Campus: ground, roads, gates, buildings B01–B23, vegetation, interiors | **In progress** — accuracy passes ongoing |
| 2 | Rigged FPS hands, 9-slot hotbar, M67 grenade, shatterable glass, shootable lights, Voronoi wall destruction | Not started (scope-locked by the user) |
| 3 | Realistic Indian vehicles, 6-coach Violet Line Metro at X ≈ −205, 300 m city, 45+ NPCs | Not started |
| 4 | 60 FPS optimisation, spatial WebAudio, Sun/Sunset/Night, deployment | Not started |

**Nothing from Part 2 exists yet.** There is no weapon system, no hotbar and no player-triggered
destruction in `src/`. `DestructionSystem.ts` is wired up but only *registers* destructibles;
nothing fires at them. If a user reports "guns not working", that is why — it is unimplemented,
not broken.

---

## 2. Quick start

```bash
npm install --legacy-peer-deps     # REQUIRED: --legacy-peer-deps
npm run dev                        # http://localhost:5173  (binds 0.0.0.0)
npm run check                      # tsc --noEmit
npm run audit                      # geometry/road/planting validation (see §7)
npm run build                      # tsc && vite build
```

`--legacy-peer-deps` is mandatory: `@dgreenheck/three-pinata@2.0.1` does not accept
`three@0.186` as a peer dependency.

**`node_modules/` does not survive between sessions.** It is excluded from workspace snapshots,
so every resumed session must re-run `npm install --legacy-peer-deps` before `npm run dev`.

---

## 3. Environment gotchas (read before debugging)

1. **No headless screenshots.** Chromium *does* launch (libraries are staged in
   `/home/user/syslibs`) and the page loads with **zero JS errors**, but SwiftShader crashes when
   compositing this scene. Do not burn a session trying to capture pixels. Verify with
   `npm run audit`, `npm run check` and `vite build` instead — and ask the user for screenshots.
2. **`syslibs` is the fix for missing `.so` files.** `bpy` and Chromium both need it:
   ```bash
   export LD_LIBRARY_PATH=/home/user/syslibs
   ```
   These are extracted from Debian trixie packages. **Debian trixie uses `t64`-suffixed names**
   (`libatk1.0-0t64`, `libasound2t64`, `libatspi2.0-0t64`); using the unsuffixed names is what
   makes this look impossible. Fetch with `apt-get download <pkg>` (no root needed), then
   `dpkg-deb -x`.
3. **Blender works headless** via the `bpy` pip module:
   ```bash
   pip install bpy
   export LD_LIBRARY_PATH=/home/user/syslibs
   python3 -c "import bpy; print(bpy.app.version_string)"
   ```
   Export with `bpy.ops.export_scene.gltf(filepath=..., export_format='GLB')`.
   This is the intended route for modelling buildings as real meshes rather than box assemblies.
4. **`public/` must not be recreated.** Assets are served by a custom `vite.config.ts` middleware
   that streams from sibling directories (see §5). Symlinks in `public/` do not survive snapshots.
5. **`/tmp` is a small tmpfs.** Use `/var/tmp` for scratch work.
6. **Bash loops over `mm:ss` strings fail** (leading-zero minutes parse as octal). Convert to
   integer seconds first.
7. **`.git/config` is wiped between sessions** — the workspace snapshot deliberately excludes it
   because it stores the push token. The git history and commits survive, but the `origin` remote
   does not. Re-add it before pushing:
   ```bash
   git remote add origin https://<user>:<token>@github.com/hackerlemonaru/ymca-faridabad-3d-world.git
   git push -u origin main
   ```
   Commits made while the remote was missing are still in `git log` and will push fine.

---

## 4. Design rules learned from the user (do not violate)

These came from explicit corrections. Each one wasted a review cycle.

* **Never invent content.** Signage, shop units, menu boards, stencils and totems that are not
  visible in the reference material have had to be deleted repeatedly. If it is not in a photo or
  the walkthrough video, do not add it.
* **Colours must be measured, not guessed.** Sample the reference images (see §8) and use the
  measured value. The user's phrase was *"follow the building colour also the exact red one"*.
* **The ground is zoned, not one lawn.** Blanket grass plus scattered patches reads as
  "random grass blocks surfaced on the map". Use explicit surface rectangles.
* **Trees must not repeat.** A single instanced canopy at slightly different scales is rejected as
  "all trees don't look same". Six species with distinct silhouettes are used.
* **Roads need context.** Kerbs, footpaths, drains, planters, markings and junctions — and every
  road must actually connect. A road passing a building with no clearance is a bug.
* **The canteen is the ground floor of Shri Krishna Bhawan (B12).** It is *not* a separate block.
* **Scope is locked per part.** Do not start Part 2 until the user says so.
* Keep interiors believable (a bank must look like a real bank).

---

## 5. Architecture

```
ymca-3d-world/
├── index.html                     loading overlay + HUD
├── vite.config.ts                 serves ../game-assets, ../map-data, ../reference-images
├── tools/audit.ts                 geometry validator (`npm run audit`)
└── src/
    ├── main.ts                    bootstrap: renderer, lights, HDR env, build, player, presets
    ├── config/
    │   ├── campus2026.ts          VERIFIED_BUILDINGS_2026 (B01–B23), VERIFIED_GATES
    │   └── assets.ts              assetUrl() + CAMPUS_LANDMARKS (14 bookmarks)
    ├── player/PlayerSandboxController.ts   pointer-lock walk, gravity, step-up, sprint
    ├── audio/SoundFX.ts           WebAudio one-shots
    ├── systems/DestructionSystem.ts        registers glass/lights/walls (Part 2 activates it)
    └── world/
        ├── MaterialLibrary.ts     all PBR materials; colours live here
        ├── PropLibrary.ts         GLTF props + procedural furniture (picnic bench, chairs)
        ├── BuildingKit.ts         buildEnterableBuilding(): facades, stairs, walkable slabs
        ├── RoadNetwork.ts         VERIFIED_ROADS_2026 + clearance-aware road builder
        ├── VegetationLibrary.ts   6 species, instanced planting
        ├── campusPlanting.ts      the planting table + auditPlanting()
        ├── SceneOptimizer.ts      static-batch merger (draw-call reduction)
        ├── WalkableWorldPhysics.ts  flat slabs / ramps / wall AABBs
        └── CampusBuilder.ts       the orchestrator that assembles everything
```

### Build order (in `CampusBuilder.build`)
```
ground zones → RoadNetwork → walls & gates → sports/Lal Chowk → north blocks
→ 1969 spine (library, CSE, Electrical, ECE) → SW (B12 cafeteria, bank, CCSD)
→ central (Shakuntalam, workshops, C.V. Raman) → east (labs, hostels)
→ 300 m context → vegetation → SceneOptimizer
```

### Coordinate system
* **Metres. Y up. Z+ is south, X+ is east.** The Main Avenue runs along **Z = −24**.
* Buildings are axis-aligned rectangles `[minX, minZ, maxX, maxZ]`.
* Campus perimeter walls sit at `X ≈ ±173`, `Z = −120` and `Z = +114.5`.
* Player spawn: `[-184, 1.70, −24]` (just outside Gate 1).

---

## 6. The data model (edit these, not the geometry)

**`src/config/campus2026.ts`** is the single source of truth for footprints:

```ts
{ id: 'B09', shortLabel: 'Central Library', rect: [-84, -12, -24, 14], floors: 3, ... }
```

**`src/world/RoadNetwork.ts`** defines `VERIFIED_ROADS_2026` as `RoadSpec` objects: corridor rect,
surface (`asphalt` | `paver` | `concrete`), and per-side `kerbs` / `planters` / `drains`,
plus `centreLine`, `zebra`, `speedBreakers`, `parking`, `footpathStyle`.
The builder **subtracts solid building footprints** from each corridor before drawing, so a road
can never be rendered through a wall. Footpaths/planters/markings are generated per surviving piece.

**`src/world/campusPlanting.ts`** is the planting table. `auditPlanting()` checks every tree
against buildings, road corridors and paved aprons.

When you change a footprint, **re-run `npm run audit`** — it catches trees inside buildings,
roads through buildings, orphaned roads and overlapping buildings.

---

## 7. Performance

`SceneOptimizer` runs at the end of `build()` and merges all static meshes by material,
baking world transforms. Current numbers:

```
17,179 source meshes → 701 batches → 739 draw calls → 364k triangles
```

(Without it: 17k draw calls, which is what made the preview stutter.)

Optimiser skips: meshes with `userData.destructibleId` (destructibles), `userData.noMerge`
(animated props such as ceiling fans), `InstancedMesh`, and multi-material meshes.
**If you add a new interactive or animated object, flag it `userData.noMerge = true`.**

---

## 8. Reference material

| Location | What |
|---|---|
| `../reference-screenshots/` | **33 stills from the user's own walkthrough** — the colour ground truth |
| `../docs/palette_from_reference.png` | measured colour swatches + the tint used in code |
| `../reference-images/` | photo pack, grouped by exteriors/interiors/gates |
| `../map-data/` | OSM + Esri satellite ortho, labelled plan |
| `../game-assets/` | 33 in-use CC0 PBR textures + GLTF props (Poly Haven) |

Measured values (sample the images yourself before trusting these):

| surface | measured | code |
|---|---|---|
| 1969 red brick | `rgb(168,80,64)` H9 S0.62 V0.66 | `0xb05a48` |
| compacted earth | `rgb(135,106,83)` | `0xa88a6e` |
| terracotta paver | `rgb(136,103,92)` | `makeTiledPaver()` |
| lawn / verge | `rgb(69,85,46)` H85 S0.44 V0.31 | `0x5f7040` |
| road asphalt | `rgb(142,139,138)` | `makeAsphaltMaterial()` |
| cream cladding | `rgb(193,189,177)` | `0xd8d2c4` |

The authoritative walkthrough video is **https://youtu.be/oIGq-rKp_b0** — Gate 1 → Main Avenue →
Central Library → 1969 spine → Lal Chowk → Admin → Vivekanand → VC office → girls' hostel →
Shakuntalam → workshops → C.V. Raman → canteen.

---

## 9. Known limitations

* Upper floors above the 2nd floor are visual only (walkable slabs registered on GF + 1F).
* Material count is high (693 unique), so batching is capped at ~700 draw calls.
* Geometry is mostly authored from primitives in TypeScript. **Moving to Blender-authored GLB
  meshes (see §3.3) is the main quality upgrade available.**
* No headless visual regression is possible in this sandbox (§3.1).

---

## 10. Asset storage

Large, currently-unused assets are kept out of the workspace to stay under the snapshot cap.
See `../links.txt` for where they live and how to restore them.
