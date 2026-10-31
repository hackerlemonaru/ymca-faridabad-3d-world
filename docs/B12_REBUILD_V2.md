# B12 Shri Krishna Bhawan — rebuild v2

Status: rebuilt, builds clean, structural check passes. **Not yet seen rendered** — this
sandbox has no GPU, so the GPU route is still what produces the pictures.

Source stills, all under `video-analysis/B12-360/` and all pulled back from the HF bucket
during this pass (they had been pruned to three locally):

| still | what it settles |
| --- | --- |
| `01_east_elevation_entrance.jpg` | porch, canopy, blue Devanagari board, doors, granite steps, wall boards |
| `02_east_elevation_wide.jpg` | full frontage and pier rhythm |
| `03_north_stair_tower.jpg` | the long elevation, the open dog-leg stair, the concrete apron |
| `05_arc_ramp_and_tree.jpg` | the arc ramp, the tree inside it, brick pavers, SS rails |
| `06_south_side_garden_bed.jpg` | brick bed with cement coping, walkway, poster wall |
| `07_rear_balconies_cafeteria_sign.jpg` | five balconies, core window column, CAFETERIA sign |

## What was wrong, and what each complaint actually was

**1. "placed very wrongly" — the frontage was the wrong dimension, and the elevations
were on the wrong faces.** The block was 20 × 34 with the entrance on the 34 m face, so the
front read as a slab. The building is 18 m deep × 32 m wide, the entrance face *is* the
32 m one, and 01 shows four windows above the canopy with more running off both edges of
the frame — i.e. six bays, not four. Six bays now span the frontage, and the north
elevation (still 03) carries the two wide bays per floor it shows, which it previously
had none of.

**2. "random side chairs … still didn't remove".** They were real: four red picnic benches
and four white metal chairs, placed on the canteen forecourt in `CampusBuilder.ts`, plus a
pink tiled "terrace slab" standing in for the paving. The footage shows brick pavers, the
arc ramp and trees, and nothing else. All eight pieces and the slab are deleted, and
`npm run check:b12` now fails if any small standing object reappears between the steps and
the paver edge.

**3. "circular stairs only one generated".** Both arcs are built and both are now verified
present by the check (612 objects on the north arc, 631 on the south). Each is a true
polar sweep of radius 6.2 m, 24 segments, descending from the 0.9 m landing to grade, with
a dark granite skirt under the deck, twin-tube stainless rails on both edges, and a mature
tree planted just outside the arc so the ramp visibly curves around it — as in 05.

**4. "side stairs going till top floor also not generated properly".** The tower now runs
from the plinth to the roof: solid sienna parapet on the closed side, slab band at every
floor, switchback flights alternating direction per storey with granite treads, half-landing
at the north end, stainless rails on the open side, and a roof-level guard rail. It builds
346 elements and tops out at **y = 22.92** against a 21.90 m roof — the check asserts it
cannot silently regress into a stub.

**5. "some random glitches patches black circled" (image-1).** That was z-fighting, and the
cause was one line of arithmetic: the soil field sat at y = 0.006, seventy grass discs at
0.012, five puddle discs at 0.014 and a ground-decal scatter at 0.016 — four coplanar
layers within 12 mm. From above it rendered as the black blotches and pale ellipses you
circled. The puddles and the decal scatter are gone, and the worn patches are now nine
large discs, each lifted 50 mm clear of the surface beneath.

**6. "walls … should be there".** A red brick boundary wall with white coping, 2.3 m, with
piers every ~12 m, now runs down the west edge and along the south edge of the plot.

**7. "on our main road there are some trees placed".** Main Avenue is the rectangle
x −182…166, z −28.1…−19.9. Planting is now filtered through `insideRoad()` with a 1.5 m
margin, so no trunk or low canopy can overhang the tarmac (113 trees after the filter), and
`npm run check:b12` additionally asserts that no part of B12 itself stands on a carriageway.
That check caught two real errors while it was being written: the rear garden bed was
running into `west_exit`, and the boundary wall crossed both roads.

## Geometry, as built

```
footprint   18 m (X, deep)  x  32 m (Z, wide)      plinth 0.90 m
storeys     ground + 5, 3.50 m each                roof 21.90 m
east        six window bays, four-member sienna surrounds, dark recessed glazing,
            white vertical grille bars, sills, pilasters between bays
north       two wide bays per floor + open switchback stair tower projecting 4.6 m
west        five continuous balconies, chocolate fascia bands, slim rails,
            core window column, rainwater downpipe, teal CAFETERIA sign
porch       cantilevered white slab on two soffit beams (01 shows no columns),
            11.2 m span, 3.5 m projection, blue Devanagari board on the fascia
steps       5 granite risers x 0.18, treads 0.34, 9 m wide, SS rails both sides
ramps       two mirrored arcs, R 6.2 m, 1.75 m wide, tree in each arc
apron       bare concrete/soil north of the block, worn patches only
wall        red brick 2.3 m + white coping + piers, west and south edges
```

## Colour measurement

Measured with k-means over actual pixels, not by eye (`/tmp/measure.py` run over the
stills; numbers below are cluster medians).

| surface | still | measured | note |
| --- | --- | --- | --- |
| render, sunlit | 07 | `#d7ac88` | direct warm sun |
| render, diffuse | 01 | `#a2968a` | the best albedo reference |
| render, hazed | 03 | `#9d9c9c` | backlit; low confidence |
| sienna fascia / surrounds | 07 | `#583420`, `#5c4135` | dark chocolate, not brick red |
| brick pavers | 05 | `#9a817d`, `#8a726e` | dusty rose-brown |
| structure texture mean | asset | `#aaa29f` | the plaster map is neutral |

The important conclusion: the plaster albedo is a **neutral warm grey**, and the
peach/brick look in the render comes from the sun and tone mapping on top of it, not from
the material. The material was already close (`0xb9a99b`); it is unchanged. What made the
old facade read as a solid red-brown wall was not colour at all — it was v1 drawing each
window surround as **one solid box**, which covered the glass behind it, so every floor
rendered as a blank sienna panel. Frames are four separate members now, and the check
asserts no solid plate can return.

## How this is verified without a GPU

`npm run check:b12` builds the module headlessly (stubbed materials and physics), then
asserts: no non-finite positions; roof height; stair tower reaching the roof; both arcs
present; zero seating on the forecourt; zero solid window plates; zero meshes on a
carriageway. It prints the mesh/slab counts so a regression is visible in the diff.

```
meshes: 2642   slabs: 56   wall boxes: 2
stair tower: 346 elements, highest at y = 22.92 (roof 21.90)
B12 CHECK PASSED
```

`npm run audit` (roads, buildings, planting, ground zoning) also passes.
