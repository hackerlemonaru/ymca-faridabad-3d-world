# Land and foliage: what we can actually match, and how far

Research only — no assets downloaded, nothing wired up. Companion to `docs/B12_V12_STATUS.md`.

The question was: *the ground and the trees are what give the render away. With a real
server and a real texture budget, how close to the photograph can we get?*

Short answer: **materials are close to solved and cheap; foliage is where the 20 % we are
missing lives, and there is one route to near-photographic foliage that costs about three
dollars of rented GPU time.** Detail below, with the numbers.

---

## 1. What is actually limiting us today

Looking at the v29/v30 renders next to the 26 s frame, the gap is not geometry. It is five
things, in this order of importance:

| # | Symptom in our render | Cause | Fixable with |
|---|---|---|---|
| 1 | No canopy overhead on the walk; the top of the frame is empty sky | our trees stand back in the bed with short crowns; nothing overhangs the paving | foliage, not textures |
| 2 | Paving is one flat pink field, edge to edge | single tiling map at a fixed repeat, no macro variation, no dirt, no leaf litter, no wear paths | decals + macro-variation shader |
| 3 | Wall bases, kerbs and the wall/ground junction look cut out | no contact darkening, no splash-stain band | AO map + dirt decals |
| 4 | Tree trunks are uniform grey-yellow cylinders | one bark material for every species, no lichen, no wet-dark base | 3 bark variants + vertex-blended base |
| 5 | Everything is equally crisp to the horizon | the footage's real look is 60 % haze and blown-out backlight | fog + HDRI sky + bloom |

Point 2 and 3 are the cheap wins and they are pure material work. Point 1 and 4 are the
expensive ones and they are foliage work. Point 5 is a lighting job we have partly done.

---

## 2. Land: the libraries, and what is worth taking

| Source | Size | Licence | Verdict for us |
|---|---|---|---|
| **Poly Haven** | 850+ PBR textures, 990 HDRIs, 520 models, to 8K | **CC0**, no attribution | The default. Already the source of our leaf cards and most surfaces. Best quality-per-texture; smaller catalogue. |
| **ambientCG** | 2,000+ PBR materials, 420 HDRIs, to 8K | **CC0** | The breadth. Good for the dull things we need in quantity: asphalt, concrete, plaster, gravel, paving variants. |
| **Quixel Megascans (via Fab)** | ~17,000 scans; **1,500+ free starter set**, remainder from $0.99 | **Fab Standard License** — usable in *any* engine or tool | The single biggest jump available. Real *scanned* pavement, soil, tree bark, and whole trees, with 8K/4K/1K tiers already authored. |
| texturecan / 3DTextures / ShareTextures / cgbookcase | 500–1,700 each | mostly CC0 | Fill-in only. |
| Kenney, polyfork, threejsassets | small stylised GLBs | CC0/MIT | Not relevant — wrong look. |

Licence note that matters: Megascans were free-to-claim for everyone until the end of
2024; that window closed. What is free now is the **Fab Standard starter pack (~1,500
assets)**, and its licence explicitly permits use in any engine, so a three.js web build is
fine. Anything past the starter set is a per-asset purchase starting at $0.99, so the cost
of covering our whole campus with scans is realistically **tens of dollars, not thousands**.

### The specific materials this project needs

Chosen by what appears in the footage, not by what looks nice:

1. **Red brick paver, running bond, small unit** — the entire plaza. We currently use one
   map at one scale; the footage's pavers are ~200 × 100 mm and visibly vary in tone
   batch to batch. Needs: 3 tone variants + a 4K macro map.
2. **Weathered red brick, soft-fired** — the garden retaining wall and kerbs. Finger-
   marked, whitewash residue at the base.
3. **Cement render / plaster, sun-bleached** — the B12 elevations. Should be near-white at
   the top of each panel and grimy at the bottom.
4. **Soil under trees** — bare, compacted, leaf-littered. Half the "garden" in the footage
   is this, not lawn.
5. **Dry patchy lawn** — our canvas-generated lawn is flat; a scanned one fixes it.
6. **Asphalt, worn with aggregate showing** — the road beyond the plaza.
7. **Concrete, cast, with board marks** — stairs, landings, drain lids.

### Two things that are *not* a texture problem

* **Scale.** Most tiling looks fake because the tile is the wrong physical size, not
  because the map is bad. The paving must be authored so that one repeat = a real number
  of bricks. This costs code, not money.
* **Macro variation.** A single tiling map at any resolution reads as wall-to-wall
  sameness over a 30 m plaza. The standard fix is a second, very low-frequency noise
  (or a decal atlas) multiplied over the albedo — a few lines of shader, and it is the
  single highest-value ground change available to us.

---

## 3. Trees: four tiers, and they are not alternatives — they stack

| Tier | What | Tris / tree | Draw calls | Look | Licence |
|---|---|---|---|---|---|
| A | **Alpha-card canopy** (what we use) | ~60–300 | 1 per variant (instanced) | Good at 20 m+, flat up close, silhouette is the giveaway | CC0 (Poly Haven leaf cutouts) |
| B | **Procedural + PBR** — e.g. EZ Tree (MIT, three.js-native, 16 presets, bark PBR sets, wind shader, GLB export) | 10–60k | 1 per variant | Right *shape* and believable branching; leaves still carded, but driven by real branch geometry | MIT |
| C | **Scanned hero tree** — Megascans tree packs / Poly Haven models | 100k–1M | 1 each (+ 2 LODs) | Effectively photographic | Fab Standard / CC0 |
| D | **Gaussian splat capture** of a real tree | 100k–500k splats | 1 | Photographic, including the way light goes *through* the leaves | depends on capture |

The correct rig for an open world is **C for the 10–20 trees near the player, A or B for
everything beyond 30 m, and never one card tree type everywhere**. Cost: a hero scanned
tree at ~500k tris is fine in ones and twos; fifty of them is not.

What alpha cards can never do, and what gives our current trees away:

* **Translucency.** Real canopies glow when backlit. Ours are opaque cards, so they go
  dark against the sun. This is the biggest single foliage tell, and it is a *material*
  fix (thin-sheet translucency / two-sided lighting), not an asset fix.
* **Silhouette variety.** Clumped spheres of identical cards read as broccoli. The footage
  is a mess of uneven crowns, dead branches, gaps to sky.
* **Trunks.** Our trunks are smooth cylinders with one bark colour; real ones are fluted,
  lichened, wet-dark at the base, and often forked low.
* **Understory.** The footage has shrubs, saplings, weeds at the wall base, leaf litter.
  We have grass and trunks. This is cheap to add and buys a lot.
* **Motion.** Not one leaf moves in ours. A vertex wind shader on the cards costs nothing
  and removes a whole category of "this is a still render" feeling.

---

## 4. How far can we actually get? An honest ceiling

| Channel | Achievable now | Why it stops there |
|---|---|---|
| Building geometry | **~90 %** | Already measured off the footage; the residual is detail we have not modelled (service pipes, AC units, grilles) not accuracy. |
| Surface materials | **~85 %** | Scanned PBR + correct physical scale + macro variation + decals gets very close. Residual: unique dirt that no tiling map has. |
| Vegetation | **~70 %** with cards, **~85 %** with scanned hero trees, **~92 %** with splats | Cards always read as cards up close. Splats are photographic but static and do not take shadows well. |
| Lighting / atmosphere | **~85 %** | HDRI sky + physically-correct sun + distance fog matching the footage's haze + bloom. This is where our renders are furthest off *emotionally*: the real frames are backlit and hazy, ours are flat and clear. |
| Whole-frame impression at 5 m | **~80 %** | Composition, light, haze, litter and foliage motion do more for "is this real" than another 100k triangles of architecture. |

Read that column again: **the cheapest realism we can buy is atmosphere and litter, not
assets.** The footage's defining quality is a blown-out hazy backlight and a carpet of
fallen leaves. Those are a fog curve, an HDRI and one decal layer.

---

## 5. The nuclear option: reconstruct the actual site

The 360 video we already have on the VPS is a photogrammetric dataset. One 150 s walk
covers the whole east approach, the plaza, the entrance and the stair.

* Path: extract sharp frames → split the equirect frames into 6 cubemap faces or use a
  fisheye/equirect camera model → COLMAP/GLOMAP solve → gsplat training → export SPZ.
  There is a purpose-built MIT-licensed pipeline for exactly this
  (`360-video-to-gaussian-splatting`, wrapper around gsplat/3DGUT and OpenSplat with an
  equirect camera model and SPZ export). Our repo already has a `tools/splat_from_video.sh`
  that does the frame extraction and COLMAP half of it.
* **three.js r186 — the version we are on — ships a native Gaussian splat renderer.** So a
  reconstruction drops into our existing scene as one more object, no third-party runtime.
  (Spark, World Labs' three.js splat library, is the other current option; the older
  GaussianSplats3D is no longer developed.)
* Budget from current guidance: desktop 1–2 M splats at 50–100 MB for 60 FPS; laptop
  0.5–1 M at 30–50 MB. Mobile 200–500 k.
* Hardware: our VPS has **no GPU** (SwiftShader only), so training cannot happen there. A
  rented RTX 4090 is **$0.14/hr spot, $0.34/hr on-demand**; splatfacto needs ~6 GB VRAM for
  a normal scene, ~12 GB for the big variant. A single-scene train is minutes to an hour.
  **Total realistic cost: $2–10.**
* What it buys: the plaza, the walk, the bed and the trees *exactly as photographed*,
  including light through leaves.
* What it costs: it is a **static capture of one walked route** — no collision surface, no
  shadow casting, no ability to walk anywhere the camera did not go, and it fights the
  sun/time-of-day requirement because splat appearance is baked. Licensing of a splat made
  from our own footage is clean; the building is the client's own site.

**Recommendation: do not splat the world. Splat one hero strip** — the east walk from the
corner to the stair, ~40 m — and keep the modelled world around it. That single strip is
the view every screenshot is judged on, and it is the only place where 92 % vs 70 %
matters.

---

## 6. What I would do, in order

**Phase 1 — free, no GPU, ~1 day of work.** Biggest visible change per hour spent:
1. Re-author every ground material at true physical scale, 3 tone variants per surface.
2. Add macro-variation noise over the paving albedo. Kills the "flat pink field".
3. A decal layer: leaf litter, dirt splash at wall bases, drain staining, worn path.
4. Thin-sheet translucency on the leaf cards so canopies glow when backlit.
5. Fog curve + HDRI sky matched to the 26 s frame's haze and sun angle.
6. Understory: shrubs, saplings, weeds at the kerb, litter under every tree.

**Phase 2 — free assets, ~2 days.** Claim the Megascans starter pack on Fab. Take: 3
scanned hero trees, 2 bark sets, red brick paver, cast concrete, dry soil. LOD them to
25k / 6k / 1.5k tris and use them for the trees within 30 m of the walk only.

**Phase 3 — ~$5 and an afternoon.** 3DGS of the east walk from the existing 360 footage,
rendered with three.js r186's native splat renderer, layered behind/around the modelled
geometry as the hero backdrop. Judge it against the footage in the same crop we have been
using all along.

Phases 1 and 3 are where the "is this real" jump is. Phase 2 is polish.

---

## Sources

* Poly Haven — CC0, 850+ textures / 990+ HDRIs / 520+ models — https://polyhaven.com
* ambientCG — CC0, 2,000+ materials — https://ambientcg.com
* Quixel → Fab transition and the free starter pack under the Fab Standard License —
  https://support.fab.com/s/article/Fab-Transition-FAQs
* EZ Tree, MIT procedural tree library for three.js — https://threejsroadmap.com/assets/ez-tree
* three.js native Gaussian splat renderer in r186; Spark as alternative —
  https://ar-go.co/blog/gaussian-splatting-platforms/
* Splat budgets for web and viewer comparison — https://www.utsubo.com/blog/gaussian-splatting-guide
* 360 video → Gaussian splatting pipeline (MIT) —
  https://github.com/joseluissaorin/360-video-to-gaussian-splatting
* GPU rental rates, RTX 4090 — Vast.ai ~$0.14/hr spot, RunPod ~$0.34/hr on-demand —
  https://aliteq.com/cheapest-rtx-4090-rental-2026
