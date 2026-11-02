# Build log — road realism + B12 Shri Krishna Bhawan entrance

_Built 2026-10-31 from `IMG_3074.mov` (iPhone 17 Pro Max, 08:54 IST, 3840×2160 H.264,
BT.709, full range, SDR). Every geometry and colour decision below traces to a frame in
`campus-2026-video/`._

---

## 1. What was wrong, precisely

| Symptom the user reported | Actual cause found |
|---|---|
| "the road is flat and feels just like something painted" | Five separate causes: no metre-scale variation (a 4 m tile repeats), a dead-flat plane (no camber, no gutter), uniform roughness, hard material seams, and the wrong base lightness |
| "match the exact front look" of B12 | The build had **three** 0.12 m steps and **two straight bolt-on ramps**. The footage shows **six** 0.15 m risers, **two mirrored curved ramps**, a white fascia (not terracotta), and **three** distinct floor materials |
| "last time you calculated wrong colour" | Colour was quoted with no statement of sRGB vs linear, no illuminant, and no check for edge-straddling or clipping |

---

## 2. The ground system

### 2.1 New module — `src/world/SurfaceDetail.ts`

Three independent mechanisms, deliberately separate because they fix different failures.

**Macro variation** — `patchGroundMaterial()`

Analytic multi-octave value noise, sampled in **world space** so it cannot repeat with the
tile. It modulates:

- **albedo** — a ±0.30 brightness spread around 1.0 (mean preserved)
- **tint** — warm/cool lerp between `uTintWarm` and `uTintCool`
- **roughness** — so the surface is never uniformly glossy
- **dust** — a separate slow drift, heavier on asphalt and bare earth

Each material gets a different macro scale, so no two surfaces share a blotch pattern.
Live-tunable: `__ymcaWorld.mats.tuneGround({ albedo: 0.35, dust: 0.7 })`.

> **Porting note, in the file.** This uses `onBeforeCompile`, which does **not** exist on
> `WebGPURenderer` — not even on its WebGL2 fallback. The GLSL is kept in one contiguous
> string (`MACRO_GLSL`) so the later TSL port is mechanical rather than archaeological.

**Decals** — `GroundDecalSystem`

A 1024² RGBA canvas atlas holding four ground events — repair patch, crack network, oil
stain, dust drift (with leaf litter). All decals share **one material**, so the static
batcher collapses them to a single draw call. Placement is **seeded** (seed `0x20261031`),
so the layout is identical on every run and can be regression-tested.

Placement is deliberately **clustered, not uniform**: 35% of decals go to one of nine
hotspots. Uniform random scatter is itself a tell — it looks like noise, and a road surface
is not noise, it is a history of repairs.

**Form** — `makeCamberedSlab()` / `makeGutterStrip()`

Real cross-fall (1:40–1:60): the carriageway crowns by 6 cm at the centreline (3.5 cm for
pavers) and falls to a gutter at each edge. The gutter is a shallow sunken strip inside the
kerb where silt collects and a wet highlight reads.

### 2.2 Bugs found and fixed during the build

- **Decals were buried by the camber.** Laid at a single `y = 0.026`, they sat *under* the
  road at the crown (0.078) and floated at the gutters. Fixed with a `heightAt` callback
  that conforms every decal vertex to the same parabola the slab uses.
- **Camber could run the wrong way.** Combining `rotation.x` with `rotation.z` depends on
  Euler order. All orientation is now **baked into the geometry**, so the arch is
  guaranteed to cross the carriageway.
- **The fake crown overlay was removed.** It was a transparent black plane at 4% opacity —
  a darkening patch, not form. Real camber replaces it, and it costs no extra draw call.

### 2.3 Measured materials

`src/world/MaterialLibrary.ts` gains five ground materials whose colours come straight out
of `docs/colour_measurements_v2.json`:

| Material | Used for | Note |
|---|---|---|
| `paverBrickRed` | B12 plaza, brick walkways | texture mean `#4f4841`, measured lit `#cdc0be` / shaded `#7f6360` |
| `paverGreyLight` | ramp decks, stair treads, kerbside blocks | distinct from the brick plaza on purpose |
| `bareCompactedEarth` | tree strips, verge | measured `#656562` — **neutral**, not the old pink `0xa88a6e` |
| `wornApron` | patchy forecourt | measured `#8e8e88` |
| `graniteNosing` | stair nosings, plinth band | polished, roughness 0.28 |

**Colour discipline applied:** on every mapped material `color` stays at or near white,
because `material.color` **multiplies** the map. The old brick was tinted `0xb05a48` *on top
of* a brick map — that is a double application and is why it read oversaturated.

The asphalt keeps the vendored `asphalt_02` set (mean `#5a5954`, a warm neutral) rather than
the previous generated `#3d4147` canvas, which was both too dark and too blue.

---

## 3. B12 Shri Krishna Bhawan — the entrance, rebuilt

Reference: `campus-2026-video/2026-10-31_f1500_B12_gate_grid.jpg`

| Element | Before | Now |
|---|---|---|
| Plinth | 0.36 m (3 × 0.12) | **0.90 m (6 × 0.15)** |
| Stair | 3 straight treads | **6 risers, 300 mm treads, dark granite nosing band on every edge** |
| Ramps | 2 short straight ramps at ±10.4 m | **2 mirrored curved ramps** (quadratic Bézier in plan, 16 segments each) sweeping from 9.2 m out on the plaza to the landing |
| Railings | single pipe | **twin-tube stainless** (1.05 m + 0.58 m) on both edges of both ramps, with posts every other segment |
| Canopy | terracotta sheet, 3.42 m | **flat white fascia at 4.3 m, full 19.6 m frontage** |
| Name board | blue bg, white text | **white fascia, dark navy lettering** — श्री कृष्णा भवन |
| Glazing | dark mullioned | **blue-tinted glazing + white security grilles** (14 vertical bars per bay, framed) |
| Facade | single peach colour | **tan render + red-brown column bands + dark granite plinth band** |
| Forecourt | one zoned paver plane | **red brick plaza + grey ramp decks**, with wear decals |

**Verified by arithmetic before building:** the landing (facade → 2.35 m) and the stair
(2.35 m → 4.15 m) do not overlap; the flight rises 0.15 → 0.90 correctly; each ramp rises
0 → 0.90 along its sweep and keeps **1.05 m clearance** from the stair footprint at every
sample. An earlier draft ran the landing the full depth and buried the entire flight inside
a solid box.

**Removed:** the terracotta terrace canopy. The footage shows one continuous white fascia,
and building both produced two intersecting canopies at different heights.

---

## 4. Verification and its limits

| Check | Result |
|---|---|
| `tsc --noEmit` | clean |
| `npm run check` (incl. N8AO API guard) | clean |
| `vite build` | exit 0, 1,187 kB / 390 kB gzip |
| `npm run audit` | **AUDIT PASSED** — 19 ground zones, 15 overlaps all clipped at build time |
| Ramp/stair geometry | verified numerically (above) |
| Decal budget | ~380 in zones + ~85 on roads ≈ **470 quads**, one merged batch |
| **Visual verification** | **none — there is no GPU or browser in the build sandbox** |

Everything above is static analysis, arithmetic and build success. **Nobody has looked at
this rendering yet.** The first person to see it should check, in this order:

1. Asphalt no longer reads as a repeating tile.
2. The B12 front reads as two arms around a central stair.
3. The stair has six risers, and the nosing line is visible.
4. Decals sit *on* the road, including at the crown — not sunk or floating.
5. Frame rate — the macro shader adds a few dozen ALU ops per ground pixel.

---

## 5. What still needs doing

| Item | Status |
|---|---|
| Kerb is black/white painted | already correct — re-confirmed against 2026 footage |
| Red garden edging at planters | already present, and is a *separate* element from the kerb |
| Speed hump, zebra, drain channel | already present |
| **Height-blended seams** between asphalt → dust → earth | not done — still hard transitions in places |
| **Wetness mask** (puddles, damp patches) | not done — the footage has a real puddle |
| **10 variant ground materials** (brick paver A/B, tactile paving, cobble…) | not done — catalogue is at 5 |
| **TSL port of `MACRO_GLSL`** | deferred by design, tracked in the file |
| Manhole covers, tactile paving, painted kerb breaks at driveways | not done |
| B12 stair *tower* on the right-hand elevation | not done |
