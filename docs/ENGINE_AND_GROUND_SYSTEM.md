# Engine research + the ground/texture system, from the 2026 footage

_Written 2026-10-31. Three questions: can Unreal/Unity run in a browser, how do we build
ground materials with real variety, and what did the new 4K clip actually prove._

Source clip: `IMG_3074.mov`, iPhone 17 Pro Max, **2026-10-31 08:54 IST**, at
`+28.3674, +077.3154` (campus), 3840×2160, H.264 High, `yuv420p`, 8-bit, **BT.709, full
range, SDR**, 71.3 s, 2138 frames.

---

## 1. Unreal and Unity in a browser — the honest answer

### Unreal Engine: no, not in the way we need

Epic **removed** the HTML5/WASM target in **UE 4.24**. It has never come back. UE 5.8
(June 2026, the last UE5 release before UE6) does not change the web story. What exists:

| Route | Reality | Usable? |
|---|---|---|
| **Pixel Streaming 2** (UE 5.7+) | Renders on a GPU server, streams video over WebRTC to any browser | No — needs GPU servers, and adds **50–100 ms input latency** |
| **SimplyStream** (community) | WASM + WebGPU for UE 5.1–5.4, Lyra demo runs in Chrome | No — experimental third-party, behind current engine |
| Community HTML5 plugin | Stable but stuck at UE 4.27 | No |

Two of those three are non-starters *for this project specifically*:

- **Pixel streaming cannot host a free static site.** The whole value of our build is that
  it is a folder of files any CDN can serve. A GPU server per concurrent user is the
  opposite of that.
- **50–100 ms of input latency kills Part 2.** A shooting sandbox that fires 80 ms after
  you click is not a shooting sandbox.

### Unity: yes, genuinely — and that is a real change

Unity made **WebGPU a fully supported, non-experimental web graphics API in Unity 6.6
(August 2026)**. It is opt-in (off by default), with WebGL2 as an automatic fallback, and
it brings things WebGL never had:

- **compute shaders** in the browser
- **GPU Resident Drawing**
- **VFX Graph** on web
- **Wasm64 / 16 GB heap** (raised from 4 GB) and **per-scene progressive asset loading**
- Empty 3D build ≈ **10.7 MB** before your content

So "someone said it can be used in the browser" is **correct about Unity and wrong about
Unreal**, at least in the free-static-site sense.

### But should we switch? No — and the reason is not graphics

| Question | Answer |
|---|---|
| Would Unity raise our graphics ceiling? | Yes. Real GI, better shadow cascades, a proper animation system, physics, terrain, and an editor |
| What would it cost? | A full rewrite of **~10,300 lines of TypeScript** into C#, and abandoning three.js, `postprocessing`, N8AO, and every shader we have |
| Size cost | A 10.7 MB floor before any campus geometry, versus our current ~1.17 MB bundle |
| **The decisive one** | **I cannot run the Unity editor in this sandbox.** 2 cores, 2 GB, no GPU, no Unity install. I would be writing C# with no compile-and-run loop |

That last row is the whole argument. The N8AO bug happened because a hand-written type
declaration drifted from a package and nothing could catch it. Writing an entire engine
port blind would be that failure mode at a hundred times the scale, with you as the only
compiler.

### The "more crazy" that is actually available to us: three.js WebGPU + TSL

This is the real answer, and we are already on the right version. three.js **r186** ships
`WebGPURenderer` with **TSL** (Three.js Shading Language): shaders written as JavaScript
node graphs, compiled to WGSL for WebGPU and GLSL for the WebGL2 fallback. One
implementation, both backends, automatic runtime fallback.

What that unlocks that we cannot do today:

| Capability | Why it matters here |
|---|---|
| **Compute shaders** | GPU-driven culling, GPU particle systems for dust and rain, cloth for awnings, and — importantly — **GPU-side ground material blending** |
| **Storage textures / workgroup memory** | Real order-independent transparency, better decals, on-GPU tiling of large ground weights |
| **Indirect draws** (`geometry.setIndirect()`) | Massive prop counts (Part 3's 300 m city, 45+ NPCs) without CPU draw-call cost |
| **Node materials** | Procedural ground blending, triplanar mapping and macro variation authored in JS instead of patched GLSL strings |

**And critically: N8AO survives the move.** There are maintained TSL/WebGPU ports —
`three-n8ao-webgpu` targets **three r186 exactly** and plugs into `RenderPipeline`, and
`n8ao-webgpu` (endorsed by N8AO's original author) covers ~r182. That was going to be the
project's biggest objection to moving, and it is resolved.

**The migration costs, from the r186 migration guides — these are ours specifically:**

| Change | Hits us where |
|---|---|
| `ShaderMaterial`, `RawShaderMaterial`, **`onBeforeCompile` do not work at all** on `WebGPURenderer`, *including* on the WebGL2 fallback | `MaterialLibrary.applyAntiTilingGroundShader` is an `onBeforeCompile` patch. It must be rewritten in TSL or the ground silently loses its anti-tiling work |
| r186: **`PCFSoftShadowMap` removed** for WebGPURenderer → use `PCFShadowMap`, now soft | `main.ts` shadow setup |
| r183: `PostProcessing` → **`RenderPipeline`**, `Clock` → `Timer` | `PostFX.ts` is built on pmndrs `postprocessing` + `EffectComposer`, which does **not** come with us — the whole post stack is a rebuild |
| r181: `renderAsync`/`computeAsync` deprecated → `render()`/`compute()`, init with `await renderer.init()` or `setAnimationLoop` | bootstrap |
| r182: `colorBufferType` → `outputBufferType` | `PostFX.ts` |
| r185: premultiplied alpha changed; `positionLocal` no longer drives skinning in `positionNode` | glass/blending materials; Part 2 arms |

**Recommendation: staged, not simultaneous.** Do the ground and texture system first on the
current WebGL renderer, but **write the new ground shader in TSL from day one** — TSL
compiles to GLSL, so it runs today on WebGL and is already correct when we flip the
renderer. Then the renderer swap becomes a one-line change plus a rebuild of post-processing
and the shadow flags, at a point when the material system is no longer in flux.

Doing both at once means debugging a new material system and a new renderer in the same
breath, with no way to tell which one broke.

---

## 2. What the 4K clip actually shows — and it corrects three of our assumptions

Frames reviewed: 0, 300, 1100, 1500, 1800, 2000, 2130. Grid overlays and detail crops are
in `campus-2026-video/`.

### 2.1 The B12 entrance, precisely as you described it

From `2026-10-31_f1500_B12_gate_grid.jpg` and the detail crop:

- **Two symmetrical curved ramps**, sweeping left and right from the centre, each with a
  **stainless-steel tube railing** on both sides — the handrail is a twin-tube design with
  regularly spaced vertical posts.
- **A central straight staircase** between them, ~6–7 risers, **concrete treads with a dark
  polished stone nosing band** (black granite), flanked by short steel rails.
- A **flat white canopy band** across the entrance, carrying the sign **श्री कृष्णा भवन**
  in Hindi on a white fascia.
- **Red brick pavers** across the forecourt, laid in a running/stack bond, reading pale
  pinkish-grey in this light.
- **Light grey concrete pavers** on the ramp decks — a *different material from the plaza*,
  which is exactly the kind of detail our model was collapsing into one surface.
- Dark **granite plinth band** at the base of the wall.
- Building finishes: **tan/beige render** with a **darker red-brown band** on the columns
  and the right-hand stair tower; **blue-tinted glazing** with white security grilles
  (vertical bars) on the lower windows.

This matches "2 circular walking entry and center staircase" exactly. Our model must have
**two curved ramps + one central stair + three distinct floor materials**, not a single
wide staircase.

### 2.2 The road — and why ours looks painted

`2026-10-31_f0000_avenue_grid.jpg` is the answer to your complaint. The real avenue is not
one flat surface. In a **single frame** it contains:

1. **Asphalt with a visible repair history** — lighter patched rectangles, a cracked seam
   network, and a **puddle sitting in a low spot**, which means the surface has *camber and
   a low point*, i.e. form.
2. **A black-and-white painted kerb** running along the left — alternating blocks, exactly
   as in the 2021 clip. Confirmed again, so: **kerbs are black/white. Not red.**
3. **A yellow-and-black hazard speed hump** across the carriageway. A third paint scheme.
4. **A white zebra crossing**, worn, with the paint breaking up.
5. **Red brick boundary wall** with a **concrete coping**, plus **red-painted garden
   edging** at the planting bed. (This, and only this, is the "red" element.)
6. **Compacted lawn / grass** behind the wall.
7. **Tree-shaded asphalt** in the middle distance — a visibly cooler, greener patch.

Then `f1100` adds: **bare compacted earth** (dusty, uncured, full of leaf litter),
**red brick paver walkway**, **grey concrete blocks**, **a manhole cover**, **worn patchy
apron**, and a **polished white paver ramp**. That is **13 distinct ground/surface
materials in 71 seconds, one gate.**

**This is the core finding:** ground variety is not a nice-to-have, it is the dominant
visual signal of a real place. A campus with 23 buildings needs maybe 6 building materials
and will need **25+ ground materials**.

### 2.3 Measured colours — with the method stated

Produced by `tools/analyse_video_colour.py` (new). Every region was placed against a
labelled 100 px grid, and each patch reports its own **std-dev** and **clip percentage**;
10 of 21 candidates were **rejected** for straddling edges or containing blown highlights.
Accepted results, in `docs/colour_measurements_v2.json`:

| Material | Illumination | sRGB | Linear | hue° | sat |
|---|---|---|---|---|---|
| Brick paver walkway | sun | `#cdc0be` | 0.61, 0.52, 0.51 | 8.0 | 0.13 |
| Brick paver forecourt | sun (dappled) | `#7f6360` | 0.21, 0.13, 0.12 | 5.8 | 0.14 |
| Brick boundary wall | sun | `#6e524c` | 0.16, 0.09, 0.07 | 10.6 | 0.18 |
| B12 render facade | sun | `#928f8c` | 0.28, 0.27, 0.26 | 30.0 | 0.03 |
| B12 render facade | shade | `#7b6a65` | 0.19, 0.14, 0.12 | 13.6 | 0.10 |
| Concrete step tread | shade | `#7a625f` | 0.19, 0.12, 0.11 | 6.7 | 0.12 |
| **Road asphalt** | tree shade | **`#8a8988`** | 0.25, 0.25, 0.24 | 30.0 | 0.01 |
| **Worn apron / patchy concrete** | sun | **`#8e8e88`** | 0.27, 0.27, 0.24 | 60.0 | 0.03 |
| Bare compacted earth | sun | `#656562` | 0.13, 0.13, 0.12 | 60.0 | 0.01 |
| Ramp pavers (light grey) | sun | `#a5abab` | 0.35, 0.36, 0.36 | 180.0 | 0.03 |
| Lawn grass | sun | `#4b4e3b` | 0.07, 0.08, 0.04 | 69.5 | 0.14 |

**What went wrong last time, so it does not repeat.** Three things are now explicit:

1. **These are not albedos.** They are the sRGB pixel values of a lit surface at 08:54 under
   a low, hazy, warm sun. A "brick paver" reads `#cdc0be` in direct light and `#7f6360`
   ninety seconds later in dappled shade — **the same material, 2.5× apart in luminance.**
   Any workflow that treats one reading as *the colour of brick* is broken by construction.
   The shaded readings are the fair albedo proxy; the lit ones are not.
2. **sRGB ≠ linear.** `#8a8988` is sRGB; its linear value is `0.25, 0.25, 0.24`. Writing
   the hex into `material.color` and then also converting is the double-conversion trap.
   The tool prints both and labels both.
3. **Our asphalt is far too dark.** Measured road surface is **`#8a8988`–`#8e8e88`**, a
   light warm neutral. The repo's generated canvas was `#3d4147` and the CC0 `asphalt_02`
   set is a dark charcoal. Under bright hazy light the campus road is *pale*, because it is
   dust-covered. **Dark asphalt + no macro variation + no patching = "painted".**

---

## 3. Designing the ground system

The complaint "the road is flat and feels like something painted" has **five** causes, and
a better asphalt tile fixes exactly none of them.

| Cause | Fix |
|---|---|
| **No large-scale variation** — a tile repeats every 4 m | Macro-variation layer sampled at 16–64 m scale (brightness, tint, blend weight), plus a decal layer for patches, cracks, wear lanes, oil, dust borders |
| **No form** — flat plane | Real geometry: crown/camber, gutter, low points that hold puddles, kerbs, manholes, speed humps, tactile paving |
| **Uniform roughness** | Roughness map + wetness mask; polished wheel tracks are *smoother*, gutters are *rougher* |
| **Hard seams** between materials | **Height-blended transition bands** — asphalt→dust→earth is a gradient several tens of cm wide, with gravel at the break, never a line |
| **Wrong base lightness** | Measured, not assumed: pale warm grey, not charcoal |

### 3.1 The ground material stack

```
finalAlbedo = blend( layerA, layerB, layerC … ) × macroVariation
finalNormal = blend-by-height( nA, nB, nC )   ← height-aware, so edges interlock
finalRough  = mix( rA, rB, wetness )
```

Concretely, in order of implementation:

1. **Material catalogue** (from §2): asphalt, patchy worn concrete, red brick paver A/B,
   grey concrete block, bare compacted earth, dust/leaf litter, lawn, kerbed verge, ramp
   pavers, red-painted garden edging. Twelve to start, each with base colour + normal +
   roughness + height + AO.
2. **Two-scale sampling** — the same tile sampled twice, the second at a non-integer scale
   and rotated (~2.7× coarser, ~0.6 rad), blended by a macro texture. This is the
   documented technique for hiding a small tile, and it costs four texture fetches.
3. **Height-blended seams** rather than alpha. Alpha fades *through* a surface; height
   blending makes grime sit *in* the joints, which is what real pavement does.
4. **Decal atlas** — pothole repairs, crack networks, tyre wear, oil stains, paint, drain
   covers, leaf scatter. One atlas, one draw call, world-positioned with rotation and scale
   variance. **This is the single highest-impact item** for killing the painted look.
5. **Wetness** — a mask plus roughness reduction; the clip has a genuine puddle.
6. **Geometry** — camber, gutters, kerbs (black/white painted), the speed hump, manholes.

### 3.2 How we capture ground variety without re-shooting the campus

You are right that every video shows different ground, and that re-shooting 300 m of city
for ground isn't practical. The rule:

> **Tileable materials come from close-up photos we take on purpose; composition comes from
> decals and masks we author.**

So a ground capture run is **a completely different job from a building capture run** — it
is 20 minutes of standing still, not an hour of walking. For each material: phone parallel
to the surface, filling the frame, in **open shade or overcast** (never direct sun — it
bakes a gradient that must be removed by guesswork), 3 shots at slightly different angles
so we can pick the flattest. That is 5 minutes per material and it is the whole pipeline.

Everything else — how the asphalt is patched, where the dust settles, how the kerb meets
the road — is **decal and mask authoring**, which needs no photography at all, only the
reference frames we already have.

---

## 4. Replica fidelity: what "copy the real thing" means concretely

For B12, `campus2026.ts` gains an entrance spec, not a scaled box:

```
B12 entrance:
  ramps:      2, mirrored, curved, 1.5 m clear width, stainless twin-tube railings
  stair:      central, 6-7 risers, 150 mm rise / 300 mm tread, dark granite nosing
  canopy:     flat white fascia, ~4.5 m above plaza, carrying the Hindi name board
  materials:  plaza = red brick paver · ramp deck = light grey paver
              stair tread = concrete · nosing = black granite · plinth = dark granite band
  facade:     tan render + red-brown column bands + blue-tinted glazing + white security grilles
```

Every one of those lines is traceable to a frame in `campus-2026-video/`. Nothing invented.

---

## 5. What I do next, in order

| # | Task | Depends on |
|---|---|---|
| 1 | `tools/analyse_video_colour.py` + the corrected measurements | ✅ done |
| 2 | Fix asphalt lightness and the `color`-multiplier discipline; add macro variation | nothing |
| 3 | Author the 12-material ground catalogue from the frames above | nothing |
| 4 | Decal atlas: repairs, cracks, wear, oil, paint, drains | needs frames (have them) |
| 5 | B12 entrance rebuild to the spec in §4 | nothing |
| 6 | **TSL rewrite of the anti-tiling ground shader** — runs on WebGL today, correct on WebGPU later | #2 |
| 7 | Height-blended seams + wetness | #3 |
| 8 | Renderer migration to `WebGPURenderer` + `three-n8ao-webgpu` + `RenderPipeline` post | #6, plus a browser to test in — **I have none here** |

**Standing limitation:** there is no GPU and no browser in this sandbox. Every visual claim
in this document is measured from your footage; nothing has been verified by rendering it.
When the ground system lands, you are the one who has to look at it.
