# VIDEO ANALYSIS LOG

Every source video analysed for this project, with its URL, verified metadata, what it
was used for, and what it changed. This exists so any decision in the code can be traced
back to evidence — and so nobody re-downloads 400 MB to answer a question that is already
answered here.

**Rule:** a claim that came from a video cites an entry number. A claim with no entry
behind it is a guess and should be labelled as one.

Metadata is produced by `python3 tools/analyse_video_colour.py probe <file>`; colour
values by `... sample`, which rejects any region that straddles an edge or is clipped.

---

## Entry 1 — Campus walkthrough 2021 (third party)

| | |
|---|---|
| **URL** | `https://www.youtube.com/watch?v=oIGq-rKp_b0` |
| **Title** | J.c. Bose YMCA university campus tour 2021 |
| **Downloaded as** | yt-dlp format `620` (highest bitrate), 244.5 MB |
| **Resolution** | **720 × 1280 portrait**, 30 fps |
| **Duration** | 932.3 s |
| **Colour** | SDR, BT.709 |
| **Captured** | 2021 (exact date unknown) |
| **Local** | not stored — re-download with yt-dlp if needed |

**Why it matters:** this is the **layout and road authority** for the whole campus. It is
the only continuous record of how the site connects together.

**What it established**
- The tour starts **outside** on Mathura Road: metro viaduct, boundary wall, traffic,
  then pans to the Golden Jubilee gate with a legible name board.
- Main Avenue, red-brick boundary walls and planting beds, zebra crossings.
- Deep red-brick academic blocks, corridors, murals, notice boards, an SBI ATM sign.
- Ends on a rooftop vantage over **terracotta pitched tile roofs** and a white block.

**What it proved wrong in the build**
1. Kerbs read as red in places — **later corrected, see Entry 2.**
2. Several blocks have **pitched terracotta roofs**; the model used flat boxes + parapets.
3. Brick is significantly more saturated than the then-measured `0xb05a48`.

**Footage defects (why it could not be used for textures or geometry)**
720 px wide; sharpness spread 114→1188 (10×, i.e. motion blur); people throughout;
tilted horizons; blown sky highlights; **no scale reference anywhere**.

**Decode cost:** ~2 min with PyAV for a full 6112-frame pass at step 100.

---

## Entry 2 — B12 entrance approach, 4K (own capture)

| | |
|---|---|
| **URL** | `https://huggingface.co/buckets/crazylemonade/storage/resolve/IMG_3074.mov?download=true` |
| **File** | `IMG_3074.mov`, 174,647,274 B |
| **Resolution** | **3840 × 2160**, H.264 High, `yuv420p` 8-bit |
| **Colour** | **BT.709 primaries + transfer, FULL range (0–255), SDR** |
| **Duration** | 71.323 s · 2138 frames · ~30 fps |
| **Device** | Apple iPhone 17 Pro Max, iOS 27.0 |
| **Captured** | **2026-10-31 08:54:24 +0530** |
| **Location** | `+28.3674, +077.3154`, ±14.2 m |
| **Local** | `/var/tmp/campus2/IMG_3074.mov` (scratch, not in snapshot) |

Full-range is the important one: **there is no 16–235 pedestal, so no rescale should be
invented.** The previous colour error came from exactly this class of omission.

**What it established**
- The **B12 entrance in detail**: two mirrored curved ramps, central stair, white canopy
  fascia, Hindi name board, red brick plaza, grey ramp decks.
- **13 distinct ground materials in 71 seconds at one gate** — asphalt with repair
  patches, a crack network and a puddle in a low spot, black/white painted kerbs,
  yellow/black speed hump, worn zebra, brick wall with coping, red garden edging, lawn,
  bare compacted earth, brick pavers, grey concrete blocks, manhole cover, worn apron,
  white paver ramp.

**Measured colours** (see `docs/colour_measurements_v2.json`; 10 of 21 candidates were
rejected for straddling edges):

| Material | Illumination | sRGB | Linear |
|---|---|---|---|
| Road asphalt | tree shade | `#8a8988` | 0.25, 0.25, 0.24 |
| Worn apron | sun | `#8e8e88` | 0.27, 0.27, 0.24 |
| Brick paver walkway | sun | `#cdc0be` | 0.61, 0.52, 0.51 |
| Brick paver forecourt | dappled shade | `#7f6360` | 0.21, 0.13, 0.12 |
| Brick boundary wall | sun | `#6e524c` | 0.16, 0.09, 0.07 |
| B12 render facade | shade | `#7b6a65` | 0.19, 0.14, 0.12 |
| Bare compacted earth | sun | `#656562` | 0.13, 0.13, 0.12 |
| Lawn grass | sun | `#4b4e3b` | 0.07, 0.08, 0.04 |

**Key finding:** the same brick paver reads `#cdc0be` in sun and `#7f6360` in dappled
shade — **2.5× apart, ninety seconds apart.** Any workflow treating one reading as "the
colour of brick" is broken by construction. That spread is the macro-variation shader.

**Corrections it forced**
- Kerbs are **black-and-white painted blocks**; the **red is garden edging** at the
  planting beds. Two different elements — the earlier "red kerbs" note was wrong.
- Our asphalt was far too dark (`#3d4147` canvas vs measured `#8a8988`).

**Shipped as:** commit `badd94e` (road surfaces + B12 entrance).

---

## Entry 3 — B12 whole building, 360° walk (own capture)

| | |
|---|---|
| **URL** | `https://huggingface.co/buckets/crazylemonade/storage/resolve/shri-krishna-bhawan-whole-building-360-covered-top-bottom-shown-outer-strcuture-including-how-ground-is?download=true` |
| **File** | `b12_360.mov`, 435,366,243 B |
| **Resolution** | **3840 × 2160**, H.264 High, `yuv420p` 8-bit |
| **Colour** | BT.709, full range, SDR |
| **Duration** | 203.897 s · 6112 frames |
| **Device** | Apple iPhone 17 Pro Max, iOS 27.0 |
| **Captured** | **2026-10-31 08:55:42 +0530** (58 s after Entry 2) |
| **Location** | `+28.3674, +077.3157`, ±8.9 m |
| **Local** | `/var/tmp/campus/b12_360.mov` when needed — see `links.txt` for the exact URL and the /var/tmp warning (/tmp is a 992 MB tmpfs and the file is 435 MB) |

**Stills used** (all on HF, listed in `media/REMOTE_MANIFEST.txt`):

| File | Frame / time | Shows |
|---|---|---|
| `video-analysis/B12-360/01_east_elevation_entrance.jpg` | f0, t=0 s | Front elevation, canopy, board, doors, stair |
| `02_east_elevation_wide.jpg` | f500, t=17 s | Elevation with window surrounds |
| `03_north_stair_tower.jpg` | f5200, t=173 s | Dog-leg stair tower |
| `04_north_stair_tower_2.jpg` | f5300, t=177 s | Tower + car park + metro viaduct |
| `05_arc_ramp_and_tree.jpg` | f700, t=23 s | **Circular arc ramp with tree through it** |
| `06_south_side_garden_bed.jpg` | f1500, t=50 s | Brick-edged garden bed, soil, red wall |
| `07_rear_balconies_cafeteria_sign.jpg` | f3700, t=123 s | Five balconies + CAFETERIA sign |
| `sheet_00..03.jpg` | every 100 frames | Full contact sheets |

### What the walk established — the building as a whole

**Massing:** **SIX storeys** above the plinth (ground + 5 balcony levels), tall and
narrow, ~20 m × 34 m footprint, ~21–22 m to the parapet. `campus2026.ts` was corrected
from 5 floors / 18.8 m to **6 floors / 21.9 m**.

**East (entrance) elevation:**
- Flat **white canopy fascia** carrying **श्री कृष्णा भवन** in deep blue on white.
- Porch carried on **two square columns** set proud of the facade with sienna caps.
- Ground floor: **two glazed double doors** either side of a recessed notice alcove,
  flanked by **louvred** windows.
- Upper floors: **3–4 bays** of windows, each in a **chocolate/sienna square surround**,
  with **vertical white security grilles**.
- **Sienna pilasters** at the block ends.

**The circular entry (the user's "circular staircase"):** these are **large circular arc
ramps**, not small curves — roughly 7.6 m radius sweeping ~85°. Critically, on the
northern side the arc is **built around a mature tree**, which grows up through the inner
radius of the ramp. That tree-in-the-arc is the single most distinctive thing about the
frontage and it was completely absent from the model.

**North end:** an **open-sided dog-leg stair tower** projecting past the building line,
with **solid rendered spandrel bands** per floor, half-landings, and stainless railings.

**Rear (west) elevation — completely different from the front:** **five continuous open
balconies** with sienna slab fascia and stainless railings, a narrow window column at the
north end, and a ground floor carrying a **teal "CAFETERIA" sign with a yellow cup**.

**Ground and surroundings (previously left empty):**
- **Brick-edged garden beds**, ~0.45 m high, filled with soil and planted with mature
  trees — the "boundary garden". They run along the flanks and the rear.
- **Red brick paver walkway** wrapping the building.
- **Behind the block: a large expanse of BARE COMPACTED SOIL**, patchy grass and
  **standing water in the low spots** — emphatically not lawn.
- The campus **red-brick boundary wall with a white coping** further out.
- Neighbours: white/cream 4-storey hostel blocks, a tall grey block, and at t≈187–190 s
  the **NH-44 metro viaduct**.

**Shipped as:** `src/world/buildings/ShriKrishnaBhawan.ts` — the exterior replica, moved
out of `CampusBuilder` because the building turned out to be far too specific to share a
generic enterable-block builder.

---

## Pulling this material

```bash
python3 tools/hf_media_sync.py list                    # what is on HF
python3 tools/hf_media_sync.py pull video-analysis     # fetch the B12 crops + sheets
python3 tools/hf_media_sync.py index                   # rebuild media/REMOTE_MANIFEST.txt
```

Direct URL form:
`https://huggingface.co/buckets/crazylemonade/storage/resolve/media/<path>?download=true`

---

## Standing caveats

- **No GPU or browser exists in the build sandbox.** Every colour, dimension and material
  claim above is measured from footage or computed from geometry. **Nothing has been
  visually verified by rendering it.** The person opening the preview is the first to see
  it.
- All captures are from **08:54–08:55 on one October morning**: low, hazy, warm sun. Lit
  samples carry that cast. Shaded samples are the fair albedo proxy.
- **Approximate dimensions are acceptable and labelled as such.** Storey counts, arc
  radii and bed widths are read off the footage by eye and cross-checked by arithmetic
  (e.g. the stair/landing/ramp clearance checks), not surveyed.

---

## Entry 4 — the two source .mov files, re-fetched in full (2026-10-31)

Both arrived as direct bucket objects this time, not as frame dumps, so the analysis below
is from the footage itself rather than from stills someone else chose.

| # | file | link | spec |
| --- | --- | --- | --- |
| 4 | `shri-krishna-bhawan-whole-building-360-covered-top-bottom-shown-outer-strcuture-including-how-ground-is` | `https://huggingface.co/buckets/crazylemonade/storage/resolve/shri-krishna-bhawan-whole-building-360-covered-top-bottom-shown-outer-strcuture-including-how-ground-is?download=true` | 3840x2160 H.264, BT.709, 30000/1001 fps, **203.90 s / 6112 frames**, 435 MB |
| 5 | `main-gate-to-krishnabhawan-entry-gate` | `https://huggingface.co/buckets/crazylemonade/storage/resolve/main-gate-to-krishnabhawan-entry-gate?download=true` | 3840x2160 H.264, BT.709, 30000/1001 fps, **71.32 s / 2138 frames**, 175 MB |

Frames were pulled at `fps=1/4` (51 stills) and `fps=1/2` (36 stills) and laid out as
contact sheets; keyframes at 720p and 1600 px are kept under `video-analysis/B12-360/`.

### What entry 4 settles, by timestamp

| t | what the camera is on | consequence for the build |
| --- | --- | --- |
| 0–20 s | south end wall: canopy, blue board, doors, notice panel, granite steps, **two mirrored ramps** | entrance is on an 18 m END wall; ramps flank the steps |
| 20 s | pan around the eastern ramp and its tree | ramp skirt is rubble stone, rails are plain SS |
| 24–44 s | wide brick-paver plaza, tree lines, kerb, boundary wall | plaza is ~34 m across, brick pavers, not pink tile |
| 48–72 s | east flank: narrow paver path, brick beds with cement coping, rubble plinth | beds are low (0.5 m) with a flat coping |
| 72–116 s | north end: **bare mud field**, low brick kerb, litter, standing water, green bins, CAFETERIA sign | the field is mud with weed patches, kerbed, not lawn |
| 120–140 s | **west long face**: five balconies, chocolate fascia, core window column, CAFETERIA board on white backing | balconies are on a 32 m LONG face |
| 152–176 s | **east long face**: paired boxed windows + the **open external switchback stair** in a bay between two fins | the stair is external, mid-face, ground to roof |

**The correction that mattered:** v2 assumed the entrance face was the long one. The 18 m
faces are the ends. Both 32 m faces are long elevations — balconies on one, stair on the
other. Every proportion followed from that.

Measured colour, from these frames (k-means cluster medians, sky excluded):

| surface | t | measured |
| --- | --- | --- |
| wall, diffuse | 4 s | `#a2988f` |
| wall, direct sun | 124 s | `#c9a07d`, `#cfa686` |
| balcony fascia | 124 s | `#513425` |
| rubble plinth | 124 s | `#a08070` |
| brick pavers | 5 s (still) | `#9a817d`, `#8a726e` |
| bare mud field | 112 s | `#a3885d`, `#7d6d46`, `#c69f75` |
| granite steps | 4 s | `#3f3e31` |
| grey paved ground | 172 s | `#777a7b` |

### Entry 5 note

The gate approach was re-pulled but not re-analysed this pass; the gate/avenue geometry
already in the build came from it in an earlier session and is unchanged by the B12 work.

---

## Entry 5 — the same 360 walk, re-sampled frame by frame (2026-11-01)

Same file and link as Entry 3/4 (`shri-krishna-bhawan-whole-building-360-…`, 435 MB,
3840×2160, 203.90 s). Re-pulled from the bucket and decoded at one frame every four
seconds (51 frames, contact-sheeted 12 to a sheet), plus eleven full-width stills at the
places that mattered. Method: `imageio-ffmpeg` + Pillow; sheets and the four key stills
are committed under `docs/frames/`.

**Why re-sample:** the earlier passes worked from a handful of pre-chosen stills, and two
whole faces ended up swapped. Walking the video in order and writing down which face
appears when settles it.

| t | what the camera sees | consequence |
|---|---|---|
| 0–4 s | entrance head-on: white canopy fascia, blue **श्री कृष्णा भवन** board, two glazed doors either side of a notice panel, five granite steps, stainless rails | board sits just under the canopy edge, canopy is deep |
| 8–20 s | tilt up the entrance elevation: **two full-height sienna pilasters** break the facade, window surrounds are a dark red-brown, upper windows are white-barred | added the pilasters |
| 24–26 s | turn to the right: **red-brick paver plaza**, the arc ramp on the right with a tree through it, one tree beside the ramp | ramps turn OUT at the outer end and face each other |
| 32–44 s | wide plaza, tree line, low brick kerb, boundary wall far off across a field | the block's forecourt is a wide apron, not a 10 m strip |
| 50–72 s | narrow paver path down the block's left flank, low brick bed with one big tree | no planted beds along the entrance frontage |
| 90–120 s | **balconies** face: five continuous open balconies, sienna slab fascias, stainless rails, small **CAFETERIA** boards at ground level | balconies are on the face reached FIRST when turning right from the entrance |
| 152–176 s | **stair** face: open dog-leg switchback in a bay projecting past the wall, solid rendered spandrels, stainless rails, **three granite steps up to the bay**, a tree right at the corner | stair is on the face reached LAST |
| 184–196 s | ends on the metro viaduct and car park | — |

**The correction this forced.** With the entrance facing north, "turn right" means
walking along +X, which puts the **balconies on the east face** and the **stair on the
west face**. Every version up to v10 had them the other way round — that is the
"stairs are on the left, they should be on the right" complaint, and it is a mirror error,
not a placement detail.

**Kept as-is:** six storeys, ~18 × 32 m footprint, 21.9 m to parapet, plinth ~0.9 m, and
the entrance on the end that faces the sports ground.

## 2026-11-02 — native-resolution survey pass (frames f75 / f95 / f115)

Frames extracted at full 3840 x 2160 from `/root/video/IMG_3078.mov` (`f95` = 95 s, the
closest look at a window the footage ever gives) and cropped to the survey regions. Full
answers in `reports/vision/`. What changed as a result:

| measured | was modelled | now |
|---|---|---|
| plinth 0.50-0.65 of white stained render + 0.08 red coping | a 1.05 m tall red tiled band | 0.62 m white, 0.16 m dirt skirt, 0.09 coping |
| entrance in **polished dark granite** #2A2321 | maroon plaster | granite band 0.30 wide, 0.15 proud |
| window opening **1.15 x 1.45**, vertically proportioned | 1.50 x 1.55 square | 1.15 x 1.45 |
| surround #423238, 0.12 band (0.15 at sill), moulded **drip** over the head | 0.058 flat ring, #5a2f38 | as measured |
| sub-frame **4 panes** (mullion + transom) | 2 panes | 4 |
| grille: **22 vertical bars**, 48 mm c/c, 12 mm, **two paired flat tie bars** | 7 bars at 150 mm | as measured |
| reveal ~0.25 deep, grille sits *inside* the opening | grille 120 mm off the wall | surround 110 proud, grille 125 |
| balcony parapet 1.05 / 0.23, slab fascia 0.35, rail 4 bars at 0.18 c/c | approximate | parapet OK, rail still to fix |
| soffit fittings are **surface linear**, not recessed downlights | 5 round downlights | to fix |
| plinth **slope**: 0.50 at one end, 0.65 at the other | flat | decision pending |

The single most useful correction: the trims are all *off-white cream* (#D6D3C9) that reads
**gold in low sun**. Two passes had modelled the window frames as cream-white and assumed the
gold was the material; it is the light.

## 2026-11-21 — map-level pass (whole campus, not one block)

Frames read this session: library 24, main-gate→Krishna Bhawan 14, Shakuntalam 24,
CV Raman 12, civil 12, Lal Bahadur Shastri 24 (selected), Vivekanand 3, VC office 11,
Shri Krishna Bhawan 360 (covers the cafeteria), playground walkway.

### What the footage says about the campus as a whole
- The campus is **ivory/cream plaster with maroon trim**, not white. Old blocks 2-3 storeys.
- **Lal Bahadur Shastri (admin)** is exposed red brick: deep brick reveals, white-framed
  glazing, a brick arch over the entry, one large glazed portal with a shutter.
- **VC office** is orange-red brick with deep vertical fins, white balcony slabs on
  brackets, a warm internal-lit entrance bay and white bollards along the forecourt.
- **Vivekanand Auditorium** is red brick piers/upper band over a **white plinth storey with
  arched red-brick infill panels**, white chajjas, blue "VIVEKANAND AUDITORIUM" board.
- **Civil** is ivy-covered ivory with **red-brick window surrounds under white lintels**,
  deep open balconies with steel railings, open-air stair at the south end. Read the
  brick from 20 m — at 70 m it reads as a dark band, which is why the earlier reading of
  "maroon surrounds" was ambiguous.
- **Shri Krishna Bhawan** wall is a warm mid-beige; white-framed windows with white
  grilles; the entrance has a **white canopy with the blue Devanagari board**; the
  cafeteria block carries a blue "CAFETERIA" fascia.
- Interiors (LBS) are cream terrazzo, wall-mounted benches, white ceilings.

### Rendering faults found and fixed (all measured, not guessed)
1. `PbrTextures.apply()` forced every mapped material's colour to white, and `whitePlaster`
   pointed at `plaster_white` — a literally white albedo. **606 meshes rendered #ffffff.**
   Plaster now keeps its own albedo (a `!` scan = relief only).
2. `apply()` also multiplied authored colours by near-white scans, so colour edits could not
   show. `#scan` = tinted: the scan's own mean colour is divided out first, then the
   authored colour is applied, so a measured ivory renders as ivory.
3. Exposure was written four times and the `afternoon` preset always won. One `EXPOSURE`.
4. A `#`-prefixed scan name was not stripped before load, so every tinted mapping 404'd and
   silently kept the old canvas albedo. Found by `tools/probe_pixels.py`.
5. N8AO intensity 2.4 was removing about a stop of light from the whole frame; 1.35.
6. A standalone HueSaturation/BrightnessContrast `EffectPass` blacked out the entire frame
   on the Radeon/Vulkan path. The grade is folded into the merged main pass instead.
7. Sun shadow camera was 225 m square against a map that is 460 m across: the outer half of
   the campus and the whole city ring cast no shadows. 430 m square at 3072 px.
8. Solar panels and the weathered GI sheet roofs rendered white (bright albedo x metalness).
9. B12's plaster had `metalness 0.35`, so it reflected the dawn HDRI and read orange
   regardless of its albedo. A plastered wall is a dielectric.

### Structural changes
- New `src/world/CityContext.ts`: the 300 m city is built as **plots**, not boxes — varied
  depth, setback, height, wall material, roof finish, parapet, water tanks, stair heads,
  condensers, street openings, shopfronts on the highway, mono-pitch GI sheds with shutters,
  a sector ground plane and a street grid, 450+ street/plot trees, and a far massing ring
  at 380-800 m so the horizon is not empty.
- Terrace clutter added to every campus block (tanks on stands, stair head + cap,
  condensers), because roofs are most of what an elevated view shows.
- Campus planting: 96 trees → **362**, by rejection sampling over the campus envelope with
  the existing road/footprint filters plus a minimum separation.
- Roof slabs use their own darker material; the aerial image was mostly bright slabs.

### Verified
`tsc --noEmit` clean, `npm run build` clean, live Space rebuilt and verified
(`assets/index-B89FYSGM.js` served from https://ymca.aryandevv.space).
Renders in `docs/renders/map/`.

## 2026-11-21 (second entry) — the compound behind Shri Krishna Bhawan

The user reported, from a screenshot, that the middle of the campus was wrong: a building in
the open ground between Shri Krishna Bhawan and Vishwakarma Bhawan, a Mother Dairy kiosk, a
big green sphere, a "building behind it", and a road that should not be there.

### How each item was identified (no guessing)
Their screenshot carries a HUD position: `X -78, Z 46, elev 36.8, free-fly`. It was
reproduced exactly (`hud-user` shot) and the built-block registry was projected onto that
same camera, so the labelled frame (`docs/renders/map/which-block-a.jpg`) shows:

| mark | block | footprint |
|---|---|---|
| A | Vishwakarma Bhawan (custom module) | x -150..-118, z 57..72 |
| B | "IOB bank block" | x -150..-118, z 40..55 |
| C | CCSD workshop block | x -122..-88, z 88..101 |
| D | Training & Placement cell | x -150..-131, z 91..102 |

The user then confirmed: **delete B + C + D**, and **no road between B and Shri Krishna
Bhawan**. A was explicitly kept.

### Deleted
- **B** the whole 32 x 15 m, four-storey "IOB bank" block, its footprint row in
  `campus2026.ts`, its aprons in `groundZones.ts`, and the fascia / ATM / shutter / ramp
  fit-out built for it. The measured IOB work (fascia 1.78 m, ATM panel, ribbed shutter,
  ramp) is preserved as a fit-out and belongs on the academic block's ground floor.
- **C** the CCSD workshop block and its invented "WORKSHOP • SKILL DEVELOPMENT" banner.
- **D** the T&P cell, with its solar roof and recruiters' wall.
- The **Mother Dairy kiosk** at (-105, +77). (The Mother Dairy counter inside the cafeteria
  is untouched — that one is in the footage.)
- The **hedge sphere** on the turning-circle island, and the island itself.
- Both **roads across the compound**: `gate2_drive` now stops at x = -152 and
  `bank_approach` at x = -150, so neither crosses the ground between B and Shri Krishna
  Bhawan. Gate 2 and the west road still work.

### Replaced with open ground
The compound (x -150..-86, z 38..104) is now compacted earth with dust, trees and the
existing boundary walls — `GROUND_ZONES` gained an explicit `earth` zone there so it no
longer falls through to the mown campus lawn.

### Two rendering faults found while checking the result
1. The anti-tiling lawn shader multiplied the **whole** `diffuseColor` by the blended
   texture rather than its rgb, so the surface value that feeds the specular term was being
   scaled by the grass map. In a grazing aerial view that read as a wet sheen with bright
   streaks over the ground.
2. Lawns were sampling `aerial_grass_rock_diff_1k` — an aerial scan **containing pale
   rock**. Up close those patches read as grey-white smears. `grassLawn` and
   `grassSportsPitch` now take the `grass` scan.

### Bookkeeping
`campus2026.ts` rows B13/B14/B15 are retired with notes rather than renumbered, because the
survey table and the built world had drifted: the row named "Vishwakarma Bhawan" describes
the CCSD block, while the real Vishwakarma Bhawan has no row at all. Every block now
registers its own footprint at build time (`world/BlockRegistry.ts`), and the tools label
from that registry, so a plan label can no longer disagree with the geometry.

### New tools
- `tools/blockmap.py` — labelled plan view from the built-block registry.
- `tools/labelview.py` — labels every built block in an arbitrary camera view.
- `tools/whereami.py` / `tools/idframe.py` — enumerate what is in front of a position.

## 2026-11-21 (third entry) — the west gap, and Vishwakarma Bhawan as a whole building

Source: `vishwakarma-bhawan-building-full-360-coverage-top-bottom-full-building-shown.MOV`,
40 frames at `/home/user/campus-frames/vishwakarma-bhawan-building-full-360-coverage-to/`,
plus the user's three marked screenshots (img-1/2/3 = `uploads/image-6/7/8.png`).

### What the user marked, and what the frames say
| mark | the model before | the footage | change |
|---|---|---|---|
| img-1 | wall at x −173, Vishwakarma west face −150 → **23 m**, one scrubby grass strip | a wide, deep forecourt with a rank of mature trees right at the wall foot, dust under them | boundary, road, gate, highway and metro all moved ~18 m west; **30 m** of forecourt, planted |
| img-2 | road 7.5 m wide, hard against the bank ground | a broad open concrete apron with trees down its east verge | road now −189.5 … −178.6, 10.9 m, 28.6 m clear of both buildings; the ground where a wider bank block will go is left as dust, **nothing built** |
| img-3 | Shri Krishna Bhawan 3 m from the end of Vishwakarma's plot | clearly a much wider gap | Shri Krishna moved **8 m south** (z −3…35 → −11…27); the gap is now 30 m → **38 m** |
| video | white box, maroon frames, black punched windows, tray balconies, flat white lid | stains, khaki frames, railed recessed balconies, flat roof with a parapet ring | module rebuilt |

### Measured off the 40 frames
- **4 storeys over a 0.6 m plinth**, floor-to-floor ~3.5 m, window **1.25 × 1.55** at 0.95 m
  above the slab, one per **3.15 m** bay, with a 0.22 m projecting coping band over each.
- Frames are **khaki / yellow-tan** (`#a68a5c`, sunlit edge `#c8a870`), NOT the maroon of the
  neighbouring block; the maroon measurement in the earlier entry belongs to B12.
- Balconies are **cut into** the east flank ~1.5 m, solid white parapet ~1.0 m at the
  building line, thin steel rail on top, deep shadow soffit. No projecting trays anywhere.
- The plinth is painted render, **green-black with algae and mud splash**, red coping line
  on top (`#8d3a2c`). The staining is the subject: black damp rising from grade, vertical
  drip tracks under every head and pipe, a grey wash on the hot faces.
- Roof: flat deck, rendered parapet ring with a projecting coping, two black tanks, a stair
  head. (The white "buildings" visible behind the block on the horizon at f034 are **not**
  part of it.)

### Fixes made because of it
- The module emitted ~700 meshes; it now bakes every cement/plaster piece into one merged
  geometry per material (`Bakery`), so the window could be built the way the footage shows
  it — projecting surround with a moulded lip, recessed reveal, dripping sill, 11-bar
  grille — without paying for it in draw calls.
- The balcony bays are **real holes** in the north elevation: the face is built bay by bay
  and nothing is drawn where a void is. A tray on a flat wall with a black panel behind it
  reads as a tray on a flat wall no matter what colour it is.
- Glazing was near-black (punched-card elevation); it now carries a dirty grey map at
  roughness 0.82 so it reflects the sky the way f019 does.
- `campus2026.ts` gained a **B24 Vishwakarma Bhawan** row: the building was registered with
  the registry but missing from the survey table, which is why roads, planting keep-outs and
  the minimap all ignored it.
- Lawn: `normalScale` 0.45 of a rock normal map at 6 m tiling gave the ground a smeared
  pale sheen in grazing views; 0.16 at 3 m, and the anti-tiling scale doubled.

## 2026-11-22 — the mechanical + civil block, rebuilt from 225 frames

Sources, extracted at **1 frame per second, 1920 px wide** (the earlier pass used 1 per 3 s
at 1280 and missed most of the elevation):

- `civil-and-machinal-blockis-same-shown-from-starting-infront-og-shankutlam-to-civil-block-part-1-…MOV` — 55 frames
- `civil-block-full-360-view-part-2.MOV` — 170 frames

### Which building, settled by the user's own annotation
The frames were mid-leading: part 1 opens in front of a **2-storey rendered-white block**
with small grilles (that is B18's neighbour, NOT this building), then walks east into the
court. The user annotated their screenshot: the **3-storey white-frame/red-brick block is the
mechanical one**, and it is the one the videos show at **4 storeys**, with **Civil on the
fourth floor**. One building, two departments. There is no separate Civil block anywhere on
campus — the L-shaped "Civil & Environmental Labs" (B21) was a holding and is deleted.

### Deletions
| what | why |
|---|---|
| B19 old module, 3 floors, curved maroon entrance canopy, roof solar | wrong height, wrong entrance, wrong canopy |
| B21 "Civil & Environmental Engineering Labs" (L-shaped, x 44..84) | a holding for Civil; Civil is B19's 4th floor |
| its classroom fit-out, courtyard planting exception, survey row | follow-through |
| **the long grass block stranded in the court** | the user: "remove that grass straight long block kept" |
| the 15 m gap | widened to **38 m** |

### Measured off the frames
- **4 storeys**, floor-to-floor ~3.85 m, ~15.9 m overall — not the 12.0 m the old row had.
- **Ground floor is RENDERED**, with one dark brick band under each sill. Upper floors are
  roughly **half red brick, half white**: a tall brick spandrel from slab up to sill, a
  second band over the head. Brick is a **muted dusty red-brown** (~#8a5a4a), not oxblood.
- **White pilasters ~0.55 m wide, 0.34 m proud**, one per bay, crossing every slab band.
- **Heavy white slab band** at every floor — but ~0.22 m, not the 0.35 m first built; at
  0.35 the block read as white with red stripes instead of red with white bands.
- Windows **2.2 × 1.3**, wide and low, with a **tubular steel grating** of vertical bars
  standing proud, and a concrete **hood ledge** over each.
- Glazing is a **dirty grey-green haze you cannot see through** — not black holes.
- Entrance: an **open dog-leg stair** in its own bay, in the slab band, steel tube rails.
- Roof: flat, low parapet, **terrace boards** — tanks, stair head, dish antennas.
- AC condenser on nearly every bay's ledge, with its white drain pipe and the stain below.

### The court between Shakuntalam and the block
Not grass. **Coarse brick-on-edge paving**, sand-coloured with a yellow-ochre band across
it, worn through to the bedding, with large pale-brown standing-water stains. Down the
middle, parallel to the block: a **low dark-brick wall ~0.88 m high, 0.70 m thick, with a
white rendered coping that overhangs 80 mm** — a sitting wall, in long segments with gaps
at the crossings closed by grey bollards.
Trees: **thin pale trunks (0.18-0.28 m) with the canopy starting 3-4 m up**, two loose rows,
11-15 m apart, white painted collars at the foot. Deliberately sparse — the first pass at
~1.4 scale and 6-9 m spacing made a solid wall of canopy that hid the building.
Also: green wheelie bins, white stone benches on the wall line, drain covers, white kerb
blocks at the tarmac edge.

### Geometry cost
The block is ~1400 boxes. They are baked into one merged mesh per material
(`buildings/Bakery.ts`, extracted from the Vishwakarma module), so the bay rhythm, the
grille bars and the stair treads all cost triangles rather than draw calls.

## 2026-11-21 (second pass) — the entrance stair, read off the frames and then rebuilt

### What the frames actually show
Cropped 3× out of `p1/f032.jpg` (`/tmp/stair-zoom.jpg`) and checked against `f045/f047`:

- **One** external flight, full height, in the face — not a dog-leg, not two flights with a
  mid landing. It rises from the forecourt paving to a **first-floor landing**.
- The flight has **white rendered parapets on both sides** at seat height, and above them
  **thin bright steel rails in pairs**, with a forest of close-spaced vertical infill bars.
- At the head of the flight there is a **wide glazed frontage behind a heavy vertical-bar
  railing**, a rendered corner column on its right, and a **boarded/grille door** set in a
  rendered reveal — that door is the way in at first-floor level.
- On the right of the flight, at low level, there is a **parapet-height stub wall** and a
  loose **bamboo pole** lying at the foot. A small white plate (storey sign) on the wall.
- `f045/f047/f050` are the scruffy **north/back elevation of the white 2-storey block**,
  not this one — modelling from them was wrong and has been discarded.

### The structural conclusion, which is why the stair is shaped this way
A flight that lands on the **first** floor cannot be a four-storey block's only stair. The
external flight is therefore the **entrance and the fire escape**; the building's actual
circulation is an **internal stair that starts at ground level, immediately inside the
first-floor landing**, behind the turning door. That is what the user described as "the
turning doorway at the landing being the entrance from the outside stair to the inside
stair", and the model now does exactly that:

- `stairBayI = floor(nBays * 0.32)`, `stairW 3.0`, `stairProj 5.4`, `risers 14`,
  going = 5.4 / 13 ≈ 0.415, rise = floorH / 14.
- Landing at `plinthH + floorH`, 3-side parapet, corner column, 22-bar railing, boarded
  grille door; twin sloping rails drawn as `unitBox` segments rotated to the flight, with
  vertical infill and a post every 0.9 m; bamboo pole at the foot; storey plaque.
- `buildInternalStair`: 1.5 m clear, 12 risers, 0.28 going, per floor, up-stand wall,
  handrail posts, half-landing, door at the foot — and **real voids**: every slab is cast
  as west piece / east piece / front and back bridges split at `STAIR_BAY_FRAC 0.32`, and
  the slab band is split to match, so the well is a hole you can see up through rather
  than a decal.

Verified in `mc-stair-6`/`-7` (flight, parapets, rails, landing height) and `mc-inner-stair`
(the foot of the internal run behind the landing door).

### Court fix in the same pass
`shakuntalam_road` used to run `[-58, 16, -51, 78]` — straight through the court — and its
`planters: ['east']` put a red-brick planter and clipped hedge down the court as well. That
is the "long straight grass block" the user kept pointing at. The road now stops at
`z 42.5`, the planter is on its west side only, one speed breaker at 0.62, and the general
canopy pass has a keep-out over the whole court (`[-59, 41, -19, 79.5]`) so only the
deliberate thin-trunked rows in `MechCivilCourt` are planted there.

### Second-pass corrections to that stair (this is the part that was still wrong)

Rendering the structure from the inside out exposed three faults that no single camera
could show:

1. **The bay was a slot through the building.** The entrance bay was skipped at ground
   floor, so a 3.15 m wide, full-height hole ran clean through the block — sky at the top
   of it. It is now walled at every floor: rendered ground floor with its own door, the
   turning door at first floor, brick + window above.
2. **The core was solid**, so there was no room for an internal stair at all; the earlier
   "internal stair" floated in front of the facade. The core is now cast as **four pieces
   round a 4.3 x 8.6 m shaft** that reaches the front wall, and the slabs, the slab bands
   and the roof deck are all cast round the same hole. The well is a real hole up through
   four storeys, capped by a stair head sitting directly over it.
3. **The stair was a straight 12-riser run**, which cannot turn a corner and was 3.4 m of
   rise against a 3.85 m storey. It is now a **dog-leg**: 6 risers up the west side to a
   1.30 m half-landing at the back of the shaft, turn, 6 risers back to the front wall, so
   every floor's door lands exactly on the turning door's line. Handrails follow both
   flights; a black bar guard closes the open side of the well at each floor.

### The court, same pass
`shakuntalam_road` stopped at z 42.5 (it used to run straight through the court, and its
east planter put a hedge down the middle of it). The white lawn sliver at the court mouth
is gone. The paving is brick-on-edge with **dark 4-5 px joints and broad mottling**, tinted
0.72 and tagged `!paver_aged` — the `!` matters, because without it the scan library
forces the tint to white and the whole surface flattens to cream under this sun.

## 2026-11-22 — full re-read of the 225 frames (both clips) and what it changed

Both clips were re-boarded as contact sheets (every 30th frame, `p1` 55 frames,
`p2` 170) and the walk re-read end to end instead of from single crops. Two things came
out of it that the previous passes had wrong.

### 1. The building's parts, in the order the walk passes them

| frames | what it is | what it means for the model |
|---|---|---|
| p1 f001–f006 | the **white annexe**, single storey with a glazed corner and a black steel grating, teal/yellow panel on the corner | a small separate block on the west end, not part of the main mass |
| p1 f007–f018 | **the court** from the west: brick-on-edge paving, yellow-ochre band, **black-and-white striped kerb** at the drive edge, low sitting wall, thin high-canopy trees | the court is long, planted both sides, and reads as a *street*, not a lawn |
| p1 f019–f055, p2 f001–f060 | **the east end of the block**: rendered end wall with one big terracotta brick panel, a blank return, a dark grey two-lever wall hydrant, and the newel of the entrance stair | the end elevation is mostly plain render with a single brick panel — no windows |
| p2 f061–f125 | **the entrance**: wide flight, wide landing, side columns, department board, turning door on the flank, thin steel rails | see the entrance rebuild note below |
| p2 f126–f170 | **round the back and the far end**: rendered end wall, terracotta panels, a lean-to steel canopy over a service door, a low brick boundary wall to the west | the building is free-standing with a service side |

### 2. The facade, measured properly this time

- **One brick band per bay, under the window, from the slab up to the sill.** Everything
  **above the window head is WHITE render** — not brick. The previous model had brick above
  the head as well, which turned the elevation into a grid of brick tiles with windows
  punched through it. This is the single biggest reason the building did not look like the
  footage.
- Window: about **2.4 × 1.7 m**, sill roughly **1.0 m** above the floor, head just under the
  slab, almost the full bay width between the white piers.
- The brick is a **terracotta red**: sampled off the clean panels it is **#8f5d52 / #a77668
  / #87574f** (mean ≈ #94645a), with darker damp patches. Brick-to-plaster luminance ratio in
  the frames is ≈ 0.49; the canvas was retuned until the render sat at ≈ 0.45 when compared
  against the render's own white plaster (the whole scene renders darker than daylight video,
  so matching the ratio is the only meaningful test).
- Ground floor: recessed glazed run behind heavy grilles under the landing, brick spandrel
  over it, grille bars vertical and close.
- Every bay carries its AC condenser on the ledge, with a white drain pipe and a stain below.

### 3. The entrance, re-read (this is what "stairs are in the centre and very well made" means)

- It is a **centre feature on its own wide bay**, not a fire escape squeezed over one window.
- The flight is a **single straight run of ~17 low dark-grey treads with pale nosings**, open
  at both sides behind thin steel handrails — you can see the trees through it.
- It lands on a **wide platform** that spans the entrance on **two square columns standing
  clear of the wall**, with a **thick moulded concrete edge**, a thin steel rail round its
  open sides, and the **department board** mounted under the slab.
- It is entered from the **side**: the turning door is on one flank, in the shadow under the
  slab, which is the way from the external flight into the internal stair.
- At the foot: a bamboo pole laid across, and a green wheelie bin.

## Layout decisions in the same pass

- **Shakuntalam is back at its full 42 m (z 22..64).** Shortening it to 19 m to widen the
  court was the wrong trade: it broke the hall (barrel vault, buttress rhythm, interior
  courts) which is exactly the "you destroyed its structure" complaint. Reverted.
- **The mechanical block is set back 5 m** (front face z 79 → 84, depth unchanged, now
  z 84..102). The court between the two is now **41 m deep** and it is bought by the setback,
  not by cutting the hall.
- The court pulls back off the Shakuntalam road (COURT_X0 −49.3), the road now runs up to
  z 66 and no longer crosses it, and there is a hard `NEVER_PLANT` box over the entrance so
  no canopy can stand in front of the flight.

## 2026-11-22 (third pass) — the four things the review caught, and what was actually wrong

The user's screenshots and notes, translated into build work:

### "the stairs are different, no space beneath, all covered, different colour, not in centre"
Correct on every count, and the model was wrong the other way round from what I assumed. This
is a **built masonry stair**, not a steel fire escape:
- the flight stands on a **solid rendered mass** from the forecourt up under the treads — each
  riser gets a block from the ground to its tread, so the profile follows the flight and there
  is no void under it at all. The "open trough on the side" and then the "white cheek slab"
  were both wrong;
- treads are **warm grey stone with pale nosings**, not near-black;
- the flight is **one run wide, 1.35 m**, and the landing is a wide platform spanning **two
  bays and a bit**, carried on **two square columns at its outer corners** (measured from the
  slab edge, not the wall — that error is why the entrance read as a slot between posts);
- it is entered from the **left flank** at first-floor level, into the internal stair;
- the whole entrance bay is **one storey-high composition**: a tall dark glazed screen behind
  a heavy grille at ground level with the blue department board across its head, and the
  turning door standing open above it. Per-floor bands were what put a white lintel through
  the middle of it.

### "totally hallucinated from all sides"
- the **back face** was built on every other bay with nothing between, so the dark core showed
  through as four storeys of black voids. It is now a complete wall on every bay: piers, brick
  band under each window, white above, window with a lighter grille.
- the **back of the building** now exists at all: a **rear entrance** with a step, a door in a
  white surround, a **lean-to steel canopy** on four slim posts over it, a rainwater pipe and
  drain chamber, and a low dark-brick **yard wall** 13.5 m back. p2/f126–f170 walk all of it.
- the **end walls** are no longer blank gables: a framed terracotta brick panel 8 m wide with
  two windows per floor inside it, a rendered base step, and the wall hydrant from f030.
- **window grilles** were modelled as a full grid and rendered as solid grey panels, which is
  why every window read as a barred cell. They are now a light open frame: ~13 verticals, one
  mid rail, daylight through them.

### "move the road and wall further away"
The south perimeter road, its kerbs, verges, the boundary wall and the east connector all moved
**8 m south** (road z 103..110.5 → 111..118.5, wall z 114.5 → 122.5). The block's back face is
z 102, so the service yard behind it is now 9 m deep instead of 1 m.

### On tooling
Nothing new was needed: the bottleneck was never the renderer, it was reading the footage
properly. Every fix above came from re-boarding all 225 frames and measuring from 1:1 crops,
not from a heavier tool.

## 2026-11-22 (fourth pass) — vision-model pass over the frames, and the six real faults

The API key the user supplied was put to use instead of more eyeballing. `tools/vision_analyze.py`
sends actual 1920x1080 frames to a multimodal model with a narrow question and returns the
answer as text, so the measurements below are read off the pixels rather than guessed.

**What the model saw, and what the model got wrong before:**

1. **The stair is ON THE CENTRE PILASTER LINE.** I had it at 32 % of the bays for four passes
   while the user kept saying "in the centre". `stairBayI` is now `floor(nBays / 2)`. Worse,
   the entrance-bay *wall treatment* was matched on a separate hard-coded `0.32`, so when the
   stair moved the centre bay had no wall at all and rendered as a black slot beside the new
   stair. Both use `stairBayI` now.
2. **The flight stands on a solid masonry mass, dark grey.** There is no void under it and the
   side profile is a dark diagonal, not a white cheek. The mass is built as one stepped block
   per riser, in the stair's own stone colour, with a dark check-wall along each side.
3. **The entrance opening is GROUND FLOOR ONLY.** Above it the wall carries across, and the
   turning door is cut through *that* wall on the flight's centre line — climb, cross the
   landing, walk in. The previous two-storey hole with a small door floating in front of it was
   the single worst thing about the entrance.
4. **The landing is the width of one bay, not two and a bit**, supported by the masonry and the
   frame; the two freestanding columns I invented were never there. The landing is now a slab
   the same width as the flight + a little, with a thin steel rail round it.
5. **The long front facade has TWO different entrances** (the vision pass caught this and it
   matches the frames): the enclosed stair at the centre line, and the **main entrance** with a
   deep concrete canopy and ramp handrails — the one carrying the "DEPARTMENT OF MECHANICAL
   ENGINEERING" board. The board now sits on the wall over the ground-floor opening, behind the
   flight.
6. **The white walls were covered in a fur of grey streaks.** The render canvas drew 13–20 mm
   drip trails across the whole tile, which at facade scale read as hair over every wall. Six
   thin low-alpha trails per tile now, clean wall between them.

**End walls** (p2/f132–f145): the end is a composition — a wide white pier at the corner, then a
recessed bay in which *each floor has its own brick panel with a large window in it*, a white
band between the panels, plain render at the top storey, and a single-course brick curb at
grade. Rebuilt that way; the two ends are now identical, where before they differed.

**The yard wall was in the road.** When the perimeter road moved 8 m south, the back building's
own yard wall stayed at z 115.5 — the middle of the new carriageway, which is exactly what the
user photographed. It now sits at z 109.6, 7.6 m behind the block, clear of the kerb.

### Tooling note
`tools/vision_analyze.py --frames <jpg...> --prompt "..."` — the key is at
`~/.secrets.d/gemini.key`, chmod 600, outside the repo. Default model is a 2.5-pro; the
`gemini-3-flash-preview` / `gemini-3-flash` models answer faster and were what produced the
readings above. Use it before every geometry pass from now on.
