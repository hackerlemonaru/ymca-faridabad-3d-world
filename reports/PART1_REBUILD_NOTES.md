# Part 1 — Re-Scan & Re-Improvement Log (2nd Pass)

Photo-/video-/satellite-vetted rebuild of **J.C. Bose University of Science & Technology, YMCA, Sector 6, Faridabad**, after the first pass was rejected for wrong building placement, forced stairs + name boards on every block, identical/ugly interiors, wrong facade colours, and flat "golf-ball tree on green felt" ground.

---

## 1. What was re-scanned before touching code

| Source | What was extracted |
|---|---|
| `map-data/ymca_campus_zoom19_uhd.jpg` (Zoom-19 ortho, 0.53 m/px) | Real perimeter outline, road corridors, courtyard footprints, sawtooth workshop roof, terracotta barrel-vault roof over Shakuntalam/Library, industrial sheds east & south |
| Official physical Campus Map Board (in-game board texture) | Building/zone adjacency and the road network |
| `https://youtu.be/syefDq8-mqE` — full Hindi walkthrough transcript + 12 extracted 1080p frames | Exact walking route **Gate 1 → right-hand road → Library → CSE → Lal Chowk → Dispensary → Girls' Hostel → Multimedia block → Workshops → Shakuntalam → C.V. Raman → Academic Branch → CCSD → T&P → Mother Dairy → IOB Bank/ATM → back to Gate 1**, plus what each facade actually looks like |
| 60-photo reference pack (`reference-images/`) | Facade styles per block, real interiors (library, bank, cafeteria, auditorium, badminton hall, workshop, classrooms, CV Raman lobby) |
| IOB branch directory data | Branch = **Indian Overseas Bank, Ground Floor YMCA, Sector 6, IFSC IOBA0001466**, 24×7 ATM + CDM vestibule |
| Wikipedia / prospectus | Two hostel complexes (Kasturba/Sarojini/Mother Teresa + newer **A. Lalitha**), "auditorium in the MBA block", dispensary, canteen, Mother Dairy |

**Key route correction from the walkthrough:** after Gate 1 the presenter turns **right** onto a road that runs the length of the campus down to **Exit Gate No. 2**, with the bank/ATM, cafeteria and Mother Dairy on it — that right-hand road and the continuous **south perimeter exit road** did not exist in the previous build. They are now built as first-class walkable roads.

---

## 2. Layout corrections (`src/config/campus2026.ts`)

* Road network is now explicit and collision/curb-free at every junction:
  * **Main Entrance Avenue** `Z = -24` (`X = -182 → +166`, 8.2 m asphalt + dashed centre line + zebra crossings)
  * **Right-Hand West Exit Road** `X = -165…-157`, `Z = -20 → +110` → straight to **Gate 2**
  * **Gate 2 / Bank / Mechanics drive** `Z = 82…90`
  * **Continuous South Perimeter Exit Road** `Z = 103…110.5`, `X = -165 → +167.5`
  * **East Perimeter Exit Road** `X = 160…167.5` → straight to **Gate 3 (NE)**
  * Internal spine roads: Shakuntalam road `X = -58…-51` (with the real red fire-hydrant pipe), central `X = 33…40.5`, Girls' Hostel spur `Z = 52…59`
* Footprints re-fitted so **no building sits inside a road**: Mechanics, C.V. Raman, T&P, CCSD, hostels all pulled north of the south exit road; staff quarters re-cast as **true H-shaped 5-storey blocks** (satellite-matching), not slabs.
* **A. Lalitha Bhawan** (6-storey courtyard girls' hostel) added as `B22`; old Girls' Hostel complex (Kasturba/Sarojini/Mother Teresa) as `B23`; demolished Boys' Hostel area left as natural sandy-loam compound with trees.
* `B17` re-identified as **Dept. of Management Studies (MBA)** with the Royal Enfield CoE beside it.

---

## 3. Facade system (`src/world/BuildingKit.ts`) — per-building, per-photo

Every side of every building is now a real 3-D relief facade (projecting piers + recessed spandrel bays + sill aprons + lintel bands + projecting chajja sunshades + deeply recessed dark smoked-glass mullioned casement windows with security grilles), driven by a `style` per building:

| Style | Photo source | Rendered as |
|---|---|---|
| `ymca_1969_brick` | 01/02/04/05/06/07 | deep 0.78 m terracotta-brick piers, brick spandrels, concrete chajjas, solar roofs |
| `white_frame_red_brick` | 10/11/12 (Vivekanand Aud, Mechanical) | white structural columns + white chajjas over red-brick infill |
| `cv_raman_modern` | 13/14/12 | crisp white frames, muted mauve-plum piers, stacked-stone ground dado |
| `lalitha_hostel` | 09 | white recessed bays with warm taupe-brown columns |
| `cream_chajja_academic` | 15_12/16_34/19_10 | cream plaster + dark-brown projecting box-window frames |
| `cafeteria_modern` | 01_50/23/24 | taupe-peach plaster + champagne-ACP bands + black-granite steps |

**Forced decoration removed:** the old "staircase + name board on every building" pattern is gone. Plinths are 0.08–0.4 m with flush threshold ramps only; parapet signs now exist **only** where the real photos show them (Computer Engg., Electrical Engg., Electronics Engg., LBS Admin, IOB, CCSD, Mechanical's curved fascia, C.V. Raman, A. Lalitha, Vivekanand, North IT wing).

---

## 4. Interiors — each room type is now different

* **Central Library (Blue Portal)** — exact photo-04 composition: pink checkered tile ramp from the avenue, twin stainless handrails, rectangular royal-blue ACP portal on black-granite pedestals + canopy. Inside: bookstack aisles, packed multi-colour textbook rows, wood reading tables, **sky-blue cushioned study chairs** (photo 01), issue/return counter, split ACs, ceiling fans.
* **Indian Overseas Bank + 24×7 ATM** — a real bank, not a classroom: 3 toughened-glass teller cubicles with speak-holes and counter headers (Cashier / Student Fee / Enquiry), glowing red token display, steel strongroom door, cheque-writing stand, manager's glass cabin, and a separate ATM+CDM vestibule with two machines, keypads, card LEDs and logo hoods.
* **Classrooms** — white ceramic dado, green chalkboard in aluminium frame, podium, rows of `SchoolDesk_01`/`SchoolChair_01`, fans + tube lights; **computer lab** variant with wooden cubicles, monitors, CPUs; **MBA/CCSD/Mechanical** variants.
* **Cafeteria** — dark-brown tiled square columns, black-granite service counter, blue menu board, white-laminate tables with red/yellow/green/blue chairs (photo 08).
* **Shakuntalam** — three royal-blue synthetic badminton courts with nets on blue wheeled posts, acoustic wall strips, timber stage.
* **Vivekanand Auditorium** — black acoustic ceiling with floating white circular cloud discs (photo 04), crimson seating rows, stage, projection screen.
* **Central Workshop** — sawtooth north-light roof bays, yellow safety walkway stripes, green Indo-German lathes, steel benches with `bench_vice_01` vices, welding-shop sign.
* **C.V. Raman** — spider-glass portal + white fascia, colourful media window murals, 3-D circular-ring lobby wall, dark-walnut dado, twin chrome elevators, and the **Maharishi Narad Media TV Studio** (blue curved stage with red LED rim, sunset skyline backdrop, white interview chairs, camera).
* **Dispensary**, **LBS Admin lobby** (coffered ceiling, black granite column, waiting chairs), **T&P "OUR RECRUITERS" wall**, **Lalitha hostel portico**.

---

## 5. Ground & vegetation fixes

* **Anti-tiling ground shader** (`onBeforeCompile`): every lawn/soil plane samples two rotated UV sets (0° + 37°) with a multi-octave macro variation curve and a dry/lush tint blend — the horizontal tiling bands in the earlier screenshot are gone.
* Surfaces: Poly Haven `aerial_grass_rock` lawns & pitch, `brick_pavement_02` zig-zag pavers, procedural asphalt with `asphalt_02` normals, pink checkered campus tiles, glossy grey **Lal Chowk concrete-grid** courtyard, black-white 3-D curbs, real `floor_tiles_06` interiors and `granite_tile` plinths.
* **Trees rebuilt**: no more giant low-poly icosahedrons or robotic rows. Each tree is a merged 6-lobe organic canopy with noisy vertices, smooth normals, sun-to-shade vertex colours, forked boughs, and the authentic **painted white + terracotta base band** on Indian campus trunks; placed as irregular clusters along avenues, courtyards and compounds (instanced: 2 draw calls total).
* Boundary context is no longer empty green: NH-44 + median, elevated Metro viaduct with piers, **Escorts Mujesar station**, Sector-6 north housing/PG row, and industrial sheds east & south (Anil Rubber / India Forge massing).

---

## 6. Verification performed

* `npx tsc --noEmit` → 0 errors; `vite build` → clean (`dist/assets/index-*.js ≈ 765 kB`).
* All 34 runtime asset URLs (10 `.gltf`, 20 PBR `.jpg`, 2 `.hdr`, campus-map board, `.bin` siblings) verified **HTTP 200 with byte-exact sizes** through the dev server, served by a new `vite.config.ts` plugin that streams `../game-assets`, `../map-data`, `../reference-images` (and mirrors them into `dist/` on build) — this also fixed the previously broken asset paths.
* Shader-chunk injection points (`begin_vertex`, `map_fragment`) confirmed present in three r186.
* Fixed during review: mirrored door-gap offsets on south/west facades, IOB partition wall no longer crossing the ATM doorway, texture-path casing/naming, per-wall texture cloning (quantised cache), destructible meshes limited to entrance-facing ground-floor bays.

**Not verified:** pixels. Headless Chromium cannot run in this sandbox (missing system libs, no GPU), so the visual pass must be judged in the live preview.

---

## 7. Known limitations / next

* Upper floors above the 2nd floor are currently visual only (walkable slabs registered on GF + 1F).
* Draw-call budget is high (detailed 4-sided facades) — the 60 FPS optimisation pass is Part 4.
* Part 2 (unchanged scope): rigged FPS hands/arms, 9-slot hotbar weapons, M67 grenade blast, shatterable glass, shootable lights, Voronoi wall destruction.

---

# PART 1 — THIRD PASS (accuracy fix-up from walkthrough `oIGq-rKp_b0`)

Focus of this pass: the four things you rejected — **roads without context**, **all trees identical**, the **canteen**, and the **library**. No Part 2 work was started.

## 1. Roads — rebuilt as a real network, generated from data

New module `src/world/RoadNetwork.ts` replaces the hand-placed strips. Every road is a
`RoadSpec` (corridor rect + surface + kerb/footpath/planter/drain sides + markings), and each one
is built with a full cross-section:

kerb stone (black/white painted, re-tiled to run length) → interlocking-paver footpath →
sunken storm-drain channel with gratings → red-brick planter wall, white cap and clipped hedge →
avenue street lamps on 26 m spacing.

**Clearance clipping.** The builder subtracts every *solid* building footprint
(`floors > 0`, open grounds excluded) from each carriageway before drawing, so a road can never be
rendered through a wall. Footpaths, planters and markings are generated per surviving piece and
only on edges that are still flush with the original corridor.

**Topology fixes made after auditing the first result:**

* **NEW `library_link` road** — the campus had *no* way into its own interior. Z 15.2–21.8 is the only
  free east–west corridor (between the library/CSE row and Shakuntalam/workshops); the link now ties
  the avenue to Shakuntalam Road, the central spine and the hostel side.
* **Shakuntalam Road** no longer cuts through the library parcel — it starts north of it at Z = 16.
* **Gate 2 driveway** no longer dead-ends into the Mechanical block: it finishes in a proper paved
  **turning circle** with a planted island.
* **A. Lalitha (B22)** footprint pulled back from Z −20 to **Z −14**, giving it a genuine avenue
  setback with footpath and tree line instead of its facade sitting on the kerb.
* Junctions now tee in properly: central spine → south perimeter, hostel spur and staff-quarters
  road → east perimeter.
* Removed two "roads" that were really building aprons and collided with B17/B19/B20.

**Verified automatically, not by eye:** a BFS over road-corridor adjacency reports
**12 roads, 0 orphans** (every road reachable from Main Avenue), and
`auditPlanting()` reports **114 trees, 0 blockers** (no tree in a building, carriageway or apron).

## 2. Trees — six distinct species instead of one repeated canopy

New module `src/world/VegetationLibrary.ts` + `src/world/campusPlanting.ts`.

Species: **neem, peepal, gulmohar (flamboyant, with orange-red blossom clusters), ashoka
(columnar), royal palm (ringed bare trunk), ficus topiary**. Each has its own trunk height/radius,
bough count, crown lobe count, spread:height ratio, leaf hue and per-tree hue variance, so no two
canopies are the same mesh at the same size at the same angle. Species are assigned by location:
peepal/neem shade on the lawns, columnar ashoka lining the internal lanes, palms at the canteen and
library, clipped topiary in the formal library garden, mixed avenue trees (neem → peepal → gulmohar
→ neem) along Main Avenue. Everything is instanced per species+variant, so ~114 varied trees still
cost only a handful of draw calls. Also added hedges and flowering beds (marigold palettes).

## 3. Canteen (B12) — replica

* **Curved stepped entrance**: four concentric half-disc granite steps fanning out from the east
  storefront (r 8.4 → 4.65 m), with twin curved stainless handrails and an accessible ramp.
* **Exterior**: peach body + champagne ACP fascia band, projecting entrance canopy on slim steel
  posts, ACP end piers, glazed storefront mullions, blue CAFETERIA sign.
* **Terrace**: pink-checkered paving with **12 red slatted picnic benches with X-cross legs**
  (new reusable prop `redPicnicBench`, merged geometry), **white powder-coated metal chairs**
  (new prop `whiteMetalChair`), and standing menu boards.
* **Last outlet / shop unit** at the north end: peach body, half-open roller shutter, granite
  service counter, ACP canopy and a "CAFETERIA OUTLET — MOTHER DAIRY · COLD DRINKS · SNACKS" sign.
* Interior tables switched from multi-coloured chairs to the same white metal chairs.

## 4. Library (B09) — portal, garden and walking way

* **Paver walking way**: 11 m wide approach from the avenue footpath to the facade, paver borders
  with a pink-checkered ramped core, white painted edge kerbs and twin stainless handrails.
* **Front garden**: red-brick planter wall with white cap, clipped hedge and flowering beds either
  side of the walk, plus a topiary/palm/accent-tree row.
* **Blue ACP portal**: two red-brick piers on black-granite pedestals with white caps, a 14.4 m
  royal-blue ACP fascia carrying `PT. DEEN DAYAL UPADHYAY / CENTRAL LIBRARY` in white capitals,
  a matching lower blue band and pier returns, a **terracotta lean-to canopy** on slim steel posts,
  and a stencilled "READ · REFER · RESEARCH — ESTD. 1969" band above.

## 5. Sports ground (B01) — replica

Replaced the flat green plane: a **red-cinder 400 m track with six painted lanes** (stadium-shaped
ShapeGeometry ring), football markings (touchlines, halfway line, centre circle, penalty areas),
a **clay cricket strip with stumps** at both ends, goal frames with nets, a long-jump pit and
runway, **chain-link fencing on concrete posts with a gated entrance**, four cantilever
**floodlight masts** aimed at the centre, and a brick scorer's store.

## 6. Verification artefacts

* `docs/campus_plan_part1.svg` — top-down plan **generated from the live scene data**, so the drawing
  cannot drift from the code. Shows roads, buildings, gates and all 114 trees.
* `auditPlanting()` / road-adjacency BFS are re-runnable and are what the "0 overlaps / 0 orphans"
  claims above come from.
* `tsc --noEmit` clean; `vite build` clean (26 modules, 816 kB / 219 kB gzip); all modules and assets
  serve 200 through the preview proxy.

*(Headless pixel capture still is not possible in this sandbox — no Chromium system libraries and no
root to install them — so visual verification here is geometric/data-driven plus the generated plan,
not screenshots.)*
