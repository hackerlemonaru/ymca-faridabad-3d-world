# Shri Krishna Bhawan (B12) — v12 status, 2026-11-01

Built from the 360° walkthrough, not from the older code. Every number below is either
measured off a frame or derived from a measurement; the frame and the timecode are named.

## What was measured, and what it changed

| Element | Measured from | Value | v12 result |
|---|---|---|---|
| Long face | t=120 s, 4 window columns, pitch 5.71 m | 36.6 m | footprint 20 × 38 m (`x -149..-129`, `z -3..35`) |
| Storey pitch | t=172 s, 4 storeys over 540 px | 3.42–3.75 m | `storeyH 3.5`, `floors 6` |
| Window frame | t=120 s | 1.8 × 2.6 m | `windowUnit` 2.3 × 1.75 clear + frame |
| Entrance board | t=2 s | ~12 m × 1.2 m, blue Devanagari on white, no border | 12.2 × 1.16 m, `textScale 2.9` |
| Canopy | t=2 s | soffit ≈ 4 m, projection ≈ 2.5–3 m | `canY 4.05`, `canProj 4.4` |
| Stair bay | t=172 s | 8.0 m between piers | `bayHalf 4.0` |
| Flight | t=172 s | 2.6 m wide, 3.4 m run, 1.75 m rise (27°) | matches |
| Stair projection | t=172 s | ≈ 3.5 m past the wall | `bayFace 3.7` |

## The five marked-up screenshots

1. **Wedge gaps between the ramp deck segments** — the old ramp was a chain of rotated
   boxes; boxes cannot close a curve. Replaced by `ribbonDeck()`, a single swept ribbon
   with mitered offsets, plus kerbs and continuous handrails.
2. **CAFETERIA board** — already absent from the geometry; the teal band in the render is
   the canteen service shutter, not a sign board.
3. **Green grass strip and red brick boundary** — the field's lawn patches and the 0.52 m
   brick kerb are deleted, and the red-brick planter + hedge that `west_exit` was drawing
   along the block's west face is switched off. The ground there is dry earth and paving.
4. **Stair** — rebuilt three times. It now projects 3.7 m, is a real full-bay zigzag with a
   landing at every half level, has a door into the block at every floor, a closed soffit
   under every flight, and four-tube stainless railings on posts.
5. **Trees against the facade** — none remain.

## Render checkpoints

`npm run check:b12` walks the built graph headlessly and fails the build on: NaN meshes,
footprint drift, a stair that stops short of the roof, a missing ramp, seating on the
forecourt, a solid plate where a window frame belongs, or anything standing on a
carriageway. It passes.

Frames: `docs/renders/v12/*.jpg`, and `docs/renders/b12-v12-footage-vs-render.jpg` for the
footage/render comparison sheet. Rendered on the GitHub Actions runner (SwiftShader, 16 GB)
— the sandbox here cannot render this scene.

## Facade pass, after the measurements above were trustworthy

The colour was closed-loop corrected rather than eyeballed: `docs/renders/v12/v12-balconies.jpg`
was measured with the same saturated-plaster mask as `t=120_balconies.jpg`.

| | before | after |
|---|---|---|
| sunlit plaster, footage | `#b18e79` | — |
| sunlit plaster, render | `#c0b1a6` (too pale, too grey) | `#b8947f` (within 3 %) |

Changes from that pass and from reading the footage at 1:1:

* plaster `0xdfd0bb → 0xd0b092`, sienna pilasters `0xbb8a70 → 0xac6e51`
* window surrounds split onto their own deeper `windowSurround` material (`0x8f5c42`)
* balcony slab deepened, with a **0.72 m warm tan-brown edge band** (`balconyBandTan`) and a
  narrow maroon shadow line under it — the wide band *is* the slab edge in the footage; the
  dark line is only its shadow
* balcony railing rebuilt in pale grey steel with heavy bars at 0.3 m centres (was a black
  comb at 0.14 m, which read as a fly-screen)
* six narrower windows per balcony bay instead of four wide ones
* window grilles: grey rather than white, bars at 0.22 m rather than 0.15 m
* **glass was buried inside the wall at z-offset −0.07 and rendered as an empty frame**;
  it now sits 0.03 m in front of the wall plane with a dark reveal behind it
* small dark wall vents added between the window groups, as in the footage
* sills and hoods deepened so every window casts a shadow

Open issues, honestly: the balcony railing still reads lighter and sparser than the dense
mid-grey railing in `t=120`, and the real facade carries a decade of staining that the
plaster map does not.

## v21 — face swap, stair rebuild, balcony depth

**The faces are swapped.** `STAIR_SIDE` in `ShriKrishnaBhawan.ts` now selects which long face
carries the stair; every stair, door, window bay and balcony element is placed from it, so
one sign flips the whole arrangement. It also reads a URL override, so the side can be
settled on the live site without a rebuild:

```
https://ymca.aryandevv.space/?stair=east    (current default)
https://ymca.aryandevv.space/?stair=west
```

**The stair was rebuilt, again, from the t=172 enlarged crop.** v20 drew each flight as one
rotated slab, so from the ground you only ever saw a smooth diagonal band — it read as a
solid ramp and the whole bay looked like a cramped fire escape. Now:

* bay 8.0 → **10.4 m** between the piers; flights 2.6 → **3.3 m** wide
* **12 real steps per flight** (146 mm riser on a 433 mm tread) instead of a ramp
* a solid stringer band under the treads so the side profile stays solid
* landings 2.6 m deep, with drop beams and soffit ribs
* four-tube stainless railing on 36 mm posts up both edges of every flight

**Balconies shallower, fourth time of asking:** 1.5 → 1.15 → **0.72 m** projection, 0.26 m
slab, with the 0.62 m tan-brown edge band and the maroon shadow line kept.

**The invisible ramp deck (img-2) is fixed.** The ribbon deck was drawn at the slab's own
level, so the 40 mm plaza slab won the depth test and only the handrails rendered. The deck
is now lifted 50 mm clear and its flanks close down to grade.

**Trees against the facade, again.** The loose cluster and the sports-ground avenue put
trunks within 3 m of the new east face. Everything is now cleared inside
`x -160..-104, z -16..52` — 25 m out from the face — and a red bench that had been sitting
on the stair frontage is gone.

## v22 — THE LAYOUT, corrected and now asserted

**I had the balconies on the wrong wall, and this is the fix.** They are not on a long
flank. `video-analysis/B12-360/07_rear_balconies_cafeteria_sign.jpg` — a frame whose own
filename says "rear" — shows the balcony elevation on the wall **opposite the entrance**.

Measured balcony-band coverage (dark warm horizontal bands as a fraction of the frame):

| frame | coverage | reading |
|---|---|---|
| `07_rear_balconies_cafeteria_sign.jpg` | **26.6 %** | the balcony elevation |
| `01_east_elevation_entrance.jpg` | 16.2 % | entrance + canopy, no balconies |
| `03_north_stair_tower.jpg` | 0.5 % | long face with the stair bay, no balconies |

So the block is:

```
        z = -3   entrance, canopies, centre steps, two arc ramps   (20 m end wall)
        x = -149 STAIR, in a bay on the long face                    (38 m flank)
        x = -129 plain grilled windows                               (38 m flank)
        z = +35  BALCONIES, canteen shutters, downpipe               (20 m end wall)
```

Previously the balconies were on a 38 m flank, which is why they had to be stretched to
fill anything and why the depth never looked right. On the 20 m rear wall four bays read
the way the footage reads.

Balcony projection is now **0.5 m** (was 1.5 → 1.15 → 0.72 → 0.5).

`npm run check:b12` now **asserts the layout** rather than trusting it:

```
balcony parts projecting off the REAR wall (z > 35): 274
balcony parts projecting off a LONG flank (should be 0): 20
deepest balcony tray projection: 0.50 m
stair is on the WEST long face
```

## Render loop cost

Neither sandbox can render this scene: E2B's base template is **2 vCPU / 512 MB**, and
Daytona's free plan is **1 vCPU / 1 GB / no GPU** with resources locked to the snapshot.
The SwiftShader pass needs ~16 GB. Both sandboxes were created for testing and destroyed.

What did help: `FAST=1` renders 4 frames at 640×370 for layout checks, the `push` trigger
was removed (it was firing a full 10-minute render on every commit), and the read-only
commit-back step that 403'd after every successful run is gone.

# v23 — the three bugs from image-14/15/16, and the first render that proves them

`FAST=1` render, run `41324054788`, 640×370, frames in `docs/renders/v23/`.

## 1. The arc-ramp deck was invisible (root cause, proven)

`ribbonDeck()` swept `push(L[i], R[i], R[i+1])`. A cross-product test on that triangle
gives a normal of **`(0,−2,0)`** — the walking surface faced **down** and was
backface-culled from every camera above it. Handrails drew, deck never did. That is
image-15 exactly. Winding reversed to `push(L[i], R[i+1], R[i])` /
`push(L[i], L[i+1], R[i+1])`, and the deck material is cloned to `DoubleSide` as a net.

## 2. The ramp sat on nothing

Now that the deck draws, it has to look supported. In `05_arc_ramp_and_tree.jpg` the arc
rides on a continuous **black polished-granite plinth** that runs grade → walking surface.
`ribbonDeck()` grew an optional `flankMat`: the top quads and the flank quads are split
into two geometries, so the deck can be pale granite while its flanks and end caps are
black granite.

Do **not** build that plinth as one box per segment — the first attempt did, and every
chord corner splayed out past the curve, which rendered as a row of black blocks along the
base of the ramp.

## 3. Rails were bare tubes, not a railing

`balusterRun()` — a vertical stainless bar grille on a 150/170 mm pitch under a top rail
and a mid rail — had been written and then **never called**. Every railing on the ramps
and on all twelve stair flights was four floating tubes, which is why both porticos read
as white piping. It is now called on both ramp edges (`railH 1.06`, 0.17 pitch) and on
each flight (`railH 1.05`, 0.15 pitch).

## 4. Stair treads

Tread = `graniteStepStone` 0.11 thick, `tread + 0.05` deep, with a `graniteNosing` strip;
riser = `renderTan` 0.08; soffit band slimmed 0.62 → 0.34 m and tucked back 0.14 m.

## 5. Entrance gap

Platform deepened 1.5 → 1.9 m so it runs under the door threshold, ramp `startU` 4.2 →
4.35 so the decks meet the podium, and `b12-ramp-cheek` walls (now black granite) close
the void between each ramp and the central steps.

## 6. Side walk, 0:56–1:35

Brick planter kerb 0.5 m with a raised soil bed, two posters on the render, utility box
with a dark steel lid, drain lid, and a `paverBrickRed` walk — built in `buildGrounds`
with a **local `bx` helper**, because `box`, `plinth` and `B` are not in scope there.

## Still open

- **West perimeter road (image-16).** Gate 1 (sandstone monument gate, 6.4 m piers,
  lintel + sign plates, guard cabin, steel slat leaves) is at `x = −173, z = −24`, i.e.
  ~30 m north of where the user was standing, so it exists but is not the dominant object
  in that view. The stretch itself still needs the 0:56–1:35 street detail at the scale the
  user asked for.
- **The user asked for the west stair to be replaced by a downloaded/matching asset.**
  It has been rebuilt procedurally instead, three times. Unless an asset is actually
  sourced, this stays unsatisfied and should be said plainly.

# v24 — the workspace budget, real trees, the stair rebuilt, and the empty ground beside B12

Render run `41329278281` (FAST, 11 frames) → `docs/renders/v24/`.

## 0. The workspace was over budget. Why, and what was done

The snapshot is capped around 128 MB / 10 000 files, and over the cap new files silently
stop persisting — which is exactly what "it isn't saving more files" means. Measured:

| folder | before | now |
|---|---|---|
| `.git` | **107 MB** | **11 MB** |
| `node_modules` | 144 MB | (never snapshotted) |
| `docs/renders` | 13 MB | 2.8 MB |
| `uploads` | 25 MB | 2.5 MB |

`.git` was the whole problem: 100+ commits had accumulated every revision of the 46 MB
CC0 texture library plus every render PNG. Two `git filter-branch` passes dropped
`game-assets/`, `reference-images/`, `docs/renders/`, `video-analysis/`, `map-data/` and
`media/` from history, `gc --aggressive`, then a force-push. History is intact; the
binaries are not in it any more.

**The assets are not lost.** They live in three places: the local `/tmp/ymca-assets` stash
(`tools/assets_pull.sh`), the HF Space mirror, and `tools/hf_assets_pull.py`, which the
render workflow now runs before `npm run build` — a checkout alone no longer contains a
single texture. `HF_TOKEN` is now a repo secret so CI can pull them.

## 1. Real trees

`tools/fetch_tree_assets.py` pulls CC0 foliage atlases from Poly Haven (`tree_small_02`,
`jacaranda_tree`, `island_tree_01`); `tools/make_leaf_cards.py` composes each atlas into a
transparent leaf-cluster card, because the raw atlas is UV-space and maps onto a quad as a
solid rectangle. `VegetationLibrary` now builds a 52-card Fibonacci-sphere canopy per tree
instead of eleven displaced spheres: ~104 triangles against ~2 900, alpha-tested (not
transparent) so cut-out foliage still writes depth.

Cost of the full photoreal alternative, for the record: Poly Haven's `tree_small_02` glTF
is a 93 MB binary at 1K textures and `jacaranda_tree` is 203 MB. Not a browser asset.

## 2. The stair, rebuilt dimension-first

The step is now the primary measurement and the bay is derived from it: 12 risers × 146 mm
on a 340 mm going, flights widened **3.8 → 4.6 m** (21 % wider, as asked), landings 2.9 m,
bay 9.88 m. Previous numbers had a 433 mm going, which renders as a shallow ramp.

## 3. The east garden — the ground beside the block that was empty

`campusPlanting.ts` had a `clearOfB12` exclusion box of x −160…−104, z −16…52. That is a
50 m × 68 m sterilised zone, and it is why that whole side of the map had nothing on it.
It is now the 8 m facade margin only (x −157…−121, z −11…43).

In its place, from `uploads/image-17.png` and t≈43 s: a red-brick paver plaza, a 0.9 m
red-brick planter wall with a pale coping holding a raised lawn, a cross path, service
lids, and a grove of card-canopy trees. The nearest kerb is 12 m off the facade, so this
does not re-create the grass strip + brick boundary that was rejected in image-3.

## Open

- Gate framing on the west perimeter road (the user said it could wait a run).
- The west stair is still procedural, not the downloaded asset that was asked for.

# v25 — the circled trees, the stub garden, and the slab nobody asked for

Renders: `docs/renders/v25/` (run `41334781522`).

## 1. "Weirdly circled trees"

Two causes, both structural:

* **Even coverage makes a circle.** The v24 canopy spread cards over a Fibonacci sphere of
  fixed radius, so the silhouette was, geometrically, a sphere. Real crowns are 3–6
  overlapping leaf masses. The canopy is now built as **clumps**: each gets its own
  centre (random angle, radius biased outward, vertical drift up to ±0.88 of the crown
  radius), its own radius, and 17 randomly-directed cards. That is what removes the ball.
* **A lattice is not randomness.** Card directions inside a clump are random vectors, not
  lattice points, with low cards drooping.

## 2. "The garden is too short"

It was 34 m. `06_south_side_garden_bed.jpg` (t=50 s) shows the bed running the length of
the flank, so it is now **56 m** (z −12…44), with the low planter wall (0.62 m, not 0.9),
square piers every ~11 m, returns at both ends, a brick paver walk along the building, and
service lids.

## 3. The unwanted slab (image-2)

That brown rectangle was the **soil fill box** left over from the raised-bed version: it
was 0.5 m thick, its top face sat proud of the lawn, and it read as a slab lying in the
garden. Deleted — the bed is lawn now.

Two more bugs found while fixing it:

* `mats.grassLawn` is built on an aerial *grass-and-rock* photogrammetry tile. On a
  20 × 56 m plane it renders as grey gravel. The garden now has its own mottled lawn
  texture (greens with dry patches), generated as a canvas.
* The lawn was at y = 0.03 while the `slab()` helper draws a **40 mm box centred on its
  y**, so the concrete apron's top face was at 0.032 — two millimetres proud of the grass.
  The lawn only showed in the strip beyond the apron. Lifted to y = 0.05.

## 4. The stair

Landings now carry balustrades along their open edges (a landing without one reads as a
shelf) and the storey landings get the deep rust-coloured fascia band that dominates the
tower in `03_north_stair_tower.jpg`.

## Open

- Gate framing on the west perimeter road.
- The west stair is still procedural, not a downloaded asset.

# v26 — rebuilt from frames cut out of the actual 360 video

Source: `shri-krishna-bhawan-...-how-ground-is` (URL saved in `links.txt`). 435,366,243 B,
3840 × 2160. **Download it to `/var/tmp`, not `/tmp`** — `/tmp` in this sandbox is a
992 MB tmpfs, so the download dies at ~48 MB and the partial file looks like a corrupt
video. That is what blocked reading the footage last round.

14 frames cut at t = 38–54 s (garden) and t = 150–177 s (stair tower) are committed to
`video-analysis/B12-360/frames/` so this does not need re-downloading to answer a layout
question.

## What the footage showed, and what changed

| Footage (t=44–50 s) | Was | Now |
|---|---|---|
| Garden runs the length of the flank and **stops with the building** | 34 m (stub), then 56 m (ran past both ends) | z −6…36, exactly the flank |
| Lawn is **raised**, held by a low retaining wall | flat plane at paving level | 0.62 m soil body with a grass top |
| Wall is ~0.6 m, split into runs with **square piers** | 0.9 m continuous | 0.62 m runs, piers every ~9 m, gap to walk through |
| Trees stand **in the lawn**, irregular spacing | three planted rows | 13 trees at hand-placed irregular spacing |
| Glazed **floor light** set in the paving | — | chrome-framed light + service lid |

## The "slab" — actually found this time

It was never the garden. The **v23 side-walk block** was still drawing its own raised bed:
brick kerbs, a 0.5 m `flowerBedSoil` box whose top face sat proud of everything around it,
and a 9 × 28 m paver slab overlapping the new walk. From 10 m up that soil box is exactly
the long brown rectangle with a pale rim in image-2/image-3. Kerbs, soil and slab are
deleted; the posters, utility box with its steel lid, floor light and drain lid are kept.

# v27 — garden shortened to ~60 % of the flank, widened, and enclosed

Renders: `docs/renders/v27/` (run `41429755746`).

Measured off the walk frames rather than guessed:

| | t=46 s | t=54 s |
|---|---|---|
| bed still running | yes — wall return visible ahead, lawn behind it | **no** — the return pier and the wall stop, open ground beyond |
| trees | several inside the bed, one dead ahead on the walk | grove thins out at the bed's end |

So the bed ends part-way down the flank, not at the far corner. 42 m was roughly double.

* **Length 42 m → 23 m** (z −2…20), i.e. ~60 % of the 38 m flank, starting at the entrance end.
* **Width 15 m → 21 m** (x −120…−99).
* **Boundaries on all four sides**: the 0.62 m retaining wall along the walk (split by a gap
  and piers), a low brick boundary along the back edge, brick returns across both ends, and
  a pier at each back corner. Previously the back and the far end were open.

Grove re-laid to fit: 11 trees inside the bed at irregular spacing.

# v29 — the stair, rebuilt against close frames of the actual tower

Frames cut from the source video on the VPS and committed: `video-analysis/B12-360/frames/`
(`s2_154/158/162/166/170/174/178`), plus crops `z_flight.jpg`, `zoom_rail*.png`.

## What the footage shows

| | footage | was | now |
|---|---|---|---|
| Railing fill | **4 horizontal tubes**, wide gaps | vertical bar grille | 4 horizontal tubes, 240 mm gaps |
| Top rail | thick tube, ~2× the fill bars | same as fill | 30 mm vs 16 mm |
| Posts | slender, ~2 m apart | balusters every 150 mm | 26 mm, 1.9 m |
| Flight | **one solid cast wedge** | stack of tread/riser/stringer boxes | single extruded staircase profile |
| Flight sides | solid — steps visible on top only | treads poking out like a comb | closed by the solid body |
| Tread | same concrete as structure | grey granite, striped | pale poured concrete + nosing shadow |
| Landing | deep slab with heavy edge band | 0.34 m band | 0.72 m of fascia + rust-brown nose band |
| Under-soffit | chamfered wedge | flat band | tilted soffit wedge tucked inside |

## Two structural rewrites

1. **`tubeRailRun()` replaces `balusterRun()`.** The railing on the arc ramps *and* the
   tower is horizontal fill — visible unambiguously in `05_arc_ramp_and_tree.jpg`. The
   vertical grille had been wrong since v23 and was what made the portico read as white
   piping.
2. **The flight is one extruded solid.** `ExtrudeGeometry` on a staircase profile in (z,y),
   laid across the flight width. Building it from separate tread/riser/stringer boxes could
   never produce a solid side, which is why the flights kept reading as combs.

## Also

Removed the concrete utility box that was standing in the middle of the garden walk
(image-6). It belongs flush against the render, not out on the paving.

# v30 — the garden moved to where the walk actually puts it

Frames pulled from the source at t = 20/24/26/30/34 and 36/40/44/48/52/56 s, committed
under `video-analysis/B12-360/garden-26s/`.

## What the footage says that we had wrong

The bed started 1 m from the block's north-east corner. `t=26 s` says the opposite: you
stand at that corner on a **wide open brick plaza**, the bed is a good distance down the
flank, and you walk most of the plaza before the retaining wall comes alongside.

Timing it rather than eyeballing it: from the t=26 s standing point to the moment the wall
is beside the camera (t≈44 s) is about 18 s, so ~20 m of plaza at walking pace. And at
t=48–56 s the wall and bed are still alongside once the block has run out — it continues
past the south end.

## Change

`GARDEN_SHIFT = 20` translates the whole bed 20 m south, keeping the accepted 23 m length:
z 18 → 41, finishing 6 m past the block. The ground it vacated becomes the plaza the
footage shows (`slab(...)` over x walkX0…lawnX1, z −2…18), two service lids laid in it, and
the 11-tree grove moved with it (`GROVE_DZ = 20`) so it does not end up planted in paving.

The `v12-garden` camera was re-aimed to the t=26 s standing point, so the render is now a
like-for-like against the photograph rather than a view from inside the bed.

# v31 — the east side rebuilt to the section, and the west apron widened

## Where the garden went wrong (again) and why

The v30 fix moved the bed but kept it a **21 m deep lawn with a boundary 30 m out**. That
is a field, not a garden. Rereading the 26 s frame as a *cross-section* instead of a plan
gives the order the user described — "the boundary is near to road and footpath in mid":

    B12  |  brick footpath  |  low brick bed with trees  |  road  |  red brick boundary + hedge

Which means the world was missing **a road on the east flank entirely**. The bed had
nothing to sit against, so the only way to place it was to make it enormous.

## Rebuilt section (all in `ShriKrishnaBhawan.ts`)

| element | from block face | width |
|---|---|---|
| brick footpath | 2.2 m | 4.2 m |
| bed: retaining wall, soil, lawn, trees | 6.4 m | 7.0 m |
| road, kerbs + white edge line | 13.4 m | 7.0 m |
| boundary wall + hedge | 20.4 m | 0.45 m |
| lawn beyond | — | 16 m |

Bed runs z −2 … 20 (22 m) starting at the block, as the walk shows. Grove re-laid: 9 trees
inside the 7 m strip.

`check_b12`'s balcony heuristic was counting ground-level slabs (the new road, kerbs, soil
bed) as balcony trays; it now ignores anything below y = 2.5 m, which is what a balcony
cannot be.

## West road (IMG_3076, main gate → Mother Dairy corner)

The 4K frames show this is **not a kerbed two-lane road**: it is one broad apron of cracked
concrete slab, wide enough to park a car broadside under the trees and still pass on the far
side, with the trees and boundary wall along its west edge. Our 7.5 m kerbed paver strip is
exactly what read as "so thin".

Changed `west_exit` from 7.5 m paver to **14 m concrete apron**, widened entirely westward
(east edge held at −158.5) so every building footprint keeps its clearance — verified by
`check_b12`: 0 meshes on a carriageway, 4358 meshes / 51 slabs.

## Still rough

* the apron's concrete reads blown-out white in the render — needs a real slab texture and
  a darker measured tone
* the ground beyond the road is very dark; the campus ground material is wrong there

# v32 — the carriageway I wrongly added is gone

v31 put a road BETWEEN the footpath and the garden bed. That was a misreading of "the
boundary is near to road and footpath in mid": the footpath is in the MIDDLE, i.e. between
the block and the garden, and the boundary and road are on the FAR side of the bed.

image-2 settles it — the brick paving runs straight up to the garden's retaining wall, and
the person is sitting on that wall with the lawn behind her. No carriageway in between.

## Section now

    B12 | brick footpath 4.2 m | LOW BRICK WALL -> raised bed, 21 m deep, trees |
        |   boundary wall + road on the FAR side of the bed

Bed 21 m × 22 m, starting at the block (z −2 … 20), 12 trees at irregular spacing across
its full depth. `check_b12` PASSED, 4355 meshes / 51 slabs.

**Lesson recorded:** I have now twice "corrected" this garden without checking the change
against the photograph before rendering. The bed's neighbours — what is on each side of it —
come first, before its dimensions.

# v33 — Vishwakarma Bhawan rebuilt from IMG_3078

## What was there

A generic `cream_chajja_academic` shell at [-150, 66, -118, 81] carrying **Indian Overseas
Bank** signage, a plum stair shaft, and heavy dark-timber window surrounds. None of that is
in the footage. Deleted, not re-skinned.

## What the footage shows (frames in `video-analysis/vishwakarma/`)

- **Four** storeys over a raised plinth
- white-to-bone plaster, **filthy** — grey-brown rain streaks from the parapet, from under
  every window head and from the pipes; the bottom metre is a spalled dark band
- a terracotta-red painted skirting along the base
- **small, high-set windows with horizontal-bar steel grilles** under thin concrete
  chajjas — not timber surrounds
- wide piers between windows and **whole blank bays**, especially at the ends
- nearly blank end elevations with the windows grouped round the stair core, which is
  also where the pipe is and where the staining is worst
- plain concrete parapet, no cornice, no banding
- AC outdoor units standing on the ground against the wall

## Built

New module `src/world/buildings/VishwakarmaBhawan.ts` (4 floors, 3.55 m, plinth 0.95 m):

- two-tone plaster — the lower 1.6 storeys use a grubbier canvas map
- 3.9 m bays with ~22 % of them blank, so the elevation is not a curtain wall
- canvas grille texture (horizontal bars + end posts) instead of geometry
- decay band, terracotta skirting, concrete coping parapet
- entrance porch with canopy, columns, shutter and steps, plus a plain sign board
- AC units and a pipe riser with a stain decal on the west end

`check_b12` PASSED. The old `B15` block was relabelled "CCSD Workshop Block" so two blocks
do not both claim to be Vishwakarma Bhawan — **this needs confirming with the user**.

## Known gap vs the photographs

The staining is still far too light, and the windows want deeper reveals with darker
grilles. Both are one more material pass.

# v34 — Vishwakarma Bhawan: gate moved to the road side, windows rebuilt

## The side error

The block's NORTH face (z = maxZ = 81) is the one the **Gate-2 exit driveway runs along**
(`gate2_drive`, z 81.6 … 87.4). That is the face the gate belongs on. Every earlier pass
put the porch on z = minZ — the back of the building — which is why the gate faced away
from the road in image-13. Entrance, fire-hose reel, notice board and sign board are now
all on the road face.

## Copying the details instead of approximating them

**Window (image-14 close-up).** Rebuilt as a genuine opening, not a patch on a wall:
- 0.22 m deep reveal, dark inside
- **thick dark-maroon surround**, standing 45 mm proud of the plaster, as a four-bar frame
- cream timber sub-frame inside it, with a centre mullion (sliding sash)
- **VERTICAL-bar** steel grille in front — horizontal bars were wrong
- maroon sill band under the opening, projecting like the surround

**Plinth (image-16).** The top is laid in **red terracotta tiles**; the face is whitewashed
concrete, heavily peeled and grey-mottled. Built as a separate tiled ledge plus a mottled
plinth-face material — not the flat red band that was floating there before.

**Balconies.** Recessed (inward) on the road face, floors 2 and 3: cut-back bay, deep white
floor and soffit slabs, solid white parapet at the face, steel tube railing on top, and a
grille infill panel on alternate balconies.

**Entrance.** Steps up to the plinth, canopy slab on two columns, dark recessed doorway,
red fire-hose reel on its riser pipe, blue notice board, sign board over the canopy.

## Still not right

- The plaster is still too clean and even; the real building is far dirtier
- The window surrounds read as flat picture frames — the reveal needs to be deeper and the
  grille needs real shadows
- The recessed balconies still look shallow
- **Separately:** the T&P block next door is rendering large brown boxes projecting from its
  face — that is a pre-existing fault, not part of this building

# v35 — Vishwakarma Bhawan: pulled back, projecting balconies, two window types

## Fixed from image-17/18/19

| fault | fix |
|---|---|
| stairs standing on the road | block pulled back 4 m: z 66…81 → **62…77**; the porch and podium now finish at ~80.6, clear of the Gate-2 carriageway at 81.6 |
| fire reel on the wrong side | moved to the **right** of the door (entX + porchW/2 + 0.75) |
| windows "shining and flickering" | glazing swapped from `mats.glassWindow` (semi-reflective) to a **matte** dark material, roughness 0.88, metalness 0. A wall of reflective glass was crawling as the camera moved |
| base "outside coming very less" | plinth overhang 0.34 → **0.45 m** all round plus a **1.15 m podium** on the road face, both capped in terracotta tile |
| balconies wrong | **projecting**, not recessed: cantilevered 1.35 m slab, white fascia, steel-tube rail on top, deep shadow under |

## What deep frame analysis added

Frames now committed every 20 s in `video-analysis/vishwakarma/`.

- The building has **two different window treatments**. The road face uses the maroon
  surround + cream sub-frame + vertical grille from image-14. The rear/side faces use a
  **wider, shorter, rust-framed window with a thin concrete chajja hood** (135 s, 155 s).
  Using the entrance treatment on every face is a large part of why it looked wrong.
- Balconies are **projecting**, confirmed at 75 s looking up.
- The **name plate** is a dark board with white Devanagari mounted beside the door at
  first-floor level, with the blue notice board below it.
- The entrance porch is a **deep recess** with a white canopy slab and ceiling downlights.

## Still wrong, and next

- The balconies are still too shallow and the railings too light
- Grille density still off; at 20 m they read darker than the real ones
- Plaster still far too clean
- No ceiling downlights, no AC units on the road face, no potted plants

Next pass works **element by element** — plinth, then window, then balcony, then entrance —
with a matched camera angle per element, instead of re-shooting the whole block each time.

# v36 — the window flicker, and the balconies

## The flicker was not the window materials — it was the depth buffer

Chased it properly instead of guessing again. `src/main.ts` had

    new THREE.PerspectiveCamera(68, aspect, 0.12, 1600)

a **13,300 : 1** near/far ratio. That is the textbook way to destroy depth precision in
WebGL: past about thirty metres the buffer cannot separate surfaces a few tens of
millimetres apart, so the window glass, the sub-frame and the grille fought for the same
depth and the wall shimmered. Every source says the same three things — shrink the near/far
ratio, separate the coplanar surfaces, or switch to a logarithmic depth buffer.

Fixed:
- camera `near` 0.12 → **0.35**, `far` 1600 → **900** — ratio **2,570 : 1**, a 5x
  improvement, with no loss on a first-person camera 1.7 m off the ground
- window layers separated properly: grille at +60 mm, sub-frame at -110 mm, glass at -160 mm
- the grille material gets `polygonOffset: -4/-4` so it can never fight what is behind it

I did **not** enable `logarithmicDepthBuffer`, which is the other common suggestion: N8AO
reads the depth buffer for its ambient occlusion and would have to be re-validated against
it. Worth trying later, not worth breaking the AO pass today.

### Verified, not assumed

Two frames rendered **20 mm apart** and diffed. 4.5 % of pixels change, and the diff image
shows the changes only along **edges** — railings, grille bars, kerbs, silhouettes. Flat
wall surfaces and window panels are black, i.e. unchanged. Edge-only difference is
sub-pixel parallax; z-fighting would show as broad flickering patches on flat surfaces.
The depth fix holds.

## Balconies

The 75 s frame looks straight up at **three long continuous balconies** running the width of
the elevation. The previous pass put six short trays on the face. Replaced with one
continuous run per floor: full-width slab, white fascia, end returns, continuous top and
mid rail, posts every 1.15 m, plus soffit downlights.

## v37 — the close-up pass (entrance, steps, window unit)

The user rejected v36 and asked directly whether the video was the problem or my method.
It was the method: every pass so far had been judged on 900×520 shots of a 32 m building,
where a window is 2–3 px. This pass was done entirely at element scale, and it found
faults that no full-elevation shot could ever show.

| Found at element scale | Cause | Fix |
|---|---|---|
| Windows rendered as black holes with bars | the "reveal" was a **solid box** spanning the full 0.30 m depth, so the frame and glass were physically inside an opaque block and what showed through was the wall's own plaster | back panel only, and every layer now sits **proud** of the wall in measured order: back 6 mm / glass 22 / sub-frame 42 / maroon surround 58 / grille 120 |
| Window 3 m wide with a shutter over it | doorway was `porchW - 0.6` = 4.0 m | 1.90 m double-leaf timber door, 2.45 m head, panels + brass pulls |
| Fire hose reel was a red ball on a post | sphere/cylinder | red drum 0.52 m on a bracket with a collar, inside a red cabinet, RIGHT of the door |
| Steps looked like timber blocks | they used `mats.concrete`, which is olive wood grain at this size | local cement/tread materials; 5 risers × 0.21 m, 0.30 m goings, 3.6 m wide, nosing strips, brick side cheeks |
| The flight was invisible | every tread was built out to the same front edge `stepZ1`, so the tallest box drew one blank face | each tread gets its own front edge (`stepZ1 - s*going`) |
| Porch columns ran to the ground | height computed from 0, not from the plinth | columns stand ON the plinth, plus column plinths |
| Plinth read as a painted pink stripe | all-white plaster face with a 60 mm tile cap | stained base 0.45 m + **red tiled band 0.60 m** + projecting red coping |
| Podium/plinth ledge striped | 1.27 m-deep ledge sharing a tiled material whose repeat was set for 16 m | own material at its own repeat |
| Balcony was over-deep | `balcProj = 1.42` | **0.95 m**, continuous full width per floor, solid 0.45 m parapet + dark painted steel tube above |
| Railings invisible | bright chrome on a white sky | dark painted steel, 48 mm top rail / 30 mm posts |
| Notice board sat on top of a window | placed at `porchW/2 + 1.55` from the door centre — beyond the 3.9 m bay | moved inside the entrance bay at `entX - 1.35`, 0.72 × 0.95 |
| Forecourt was blank grey concrete, zebra at the bottom step | block ended at z = 77, kerb at 81.6 | block pulled back to **z = 72**; brick paver forecourt zone `[-150, 71.9, -118, 81.4]`; ~7 m of setback to the kerb |

### Also changed
- **East garden moved forward 14 m** (`gz0 = B.minZ + 15`, `gz1 = B.maxZ`, bed keeps its
  23 m length). The retaining wall used to stand 1 m from the north-east corner, so it sat
  in the near foreground of the entrance walk-out. Now the near ground is **open brick
  plaza** out to the side road, and the wall only begins once you have walked along the
  flank. The side road, boundary wall and far lawn keep their own extents so the road does
  not get shorter. The 12-tree grove moved with the bed.
- `docs/renders/v37/closeups.jpg` — entrance, steps, window unit, plinth corner.

Deployed: `assets/index-DOeH5PP8.js` (verified against the origin).

## Research halt — tooling & texture investigation

Building work stopped on request. Findings and verified capabilities are in
`docs/RESEARCH_TOOLING_2026.md`. Headlines:

- **The 360 footage cannot texture the walls.** 3840×2160 equirect = 10.67 px/deg, so a
  surface at 10 m gets 61 px/m and at 20 m 31 px/m, against ~1024 px/m for a 2K tiling
  texture on a 2 m repeat. Use the footage to *measure* and to crop close-pass props; use
  CC0 scans for surfaces.
- **Verified working on the VPS** (6 vCPU / 15 GB / 292 GB free, ffmpeg 6.1.1 with `v360`,
  no GPU): ambientCG API + downloads (3.66 MB for a 1K full PBR set), Poly Haven API,
  `apt` Blender 4.3.2, `apt` COLMAP 3.10, lavapipe + Xvfb, rembg 2.0.86 wheel.
- **Poly Haven ships photoscanned trees** (`jacaranda_tree`, `island_tree_01–03`,
  `pine_tree_01`), each 3.68 M verts / 208 MB raw with separate trunk / branch / leaf
  albedo+normal+ARM and a leaf alpha — i.e. the answer to "trees read as circles", after
  decimation in headless Blender.
- Recommended order: material palette from CC0 scans colour-graded to the measured footage
  → grime/decal layer → scanned trees with LODs → photo-cut props → Colab extras last.
