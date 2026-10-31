# Texture pack, own materials, and our own building kit

_Written 2026-10-30. Answers three questions: can we make a custom texture pack, can we
make our own building mockups, and what exactly Phases 3–5 are._

---

## 1. Honest inventory of what we have right now

Counted, not estimated, from `src/world/MaterialLibrary.ts` and `game-assets/textures_hdri/`:

| Thing | Count | Verdict |
|---|---|---|
| PBR texture sets | **9** (red brick, painted plaster, white plaster, brick pavement, concrete floor, granite tile, floor tiles, asphalt, aerial grass/rock) | Far too few for 23 buildings |
| Resolution | **1k only** | Marginal. 1k over a 4 m wall is ~256 px/m — below the 512 px/m floor for standard environment work |
| HDRI skies | **3** (autumn field, belfast sunset, citrus orchard) | All are *generic European/pastoral*. None of them is a North-Indian urban sky |
| Materials written by hand with flat colour, no maps | **~14** (`cvRamanPlum`, `lalithaTaupe`, `cafeteriaPeach`, `champagneAcp`, `darkBrownTrim`, `royalBlueAcp`, `iobBlue`, `workshopBlueSheet`, `terracottaRoofSheet`, `walnutWood`, `darkSteel`, `paintedPipeWhite`, `fireHydrantRed`, …) | These are the ones that read as *plastic* up close. Every one is a solid `color` + `roughness` |
| `*_arm_1k.jpg` packed maps sitting in the repo | **5 sets** | **Never loaded.** The code loads separate `_rough_1k` maps instead and discards the packed ambient-occlusion channel entirely |
| `repeat.set(x, y)` values | Hand-picked per material (`3,2` brick · `4,4` concrete · `6,36` asphalt · `5,5` pavers) | Arbitrary. Texel density therefore differs from surface to surface with no relationship to real size |

**The consequence:** two walls of the same real bricks can render at different apparent
brick sizes because they used different `repeat` values. That inconsistency is a large
part of why the scene reads "procedural" rather than photographed, and no amount of extra
post-processing fixes it.

---

## 2. Answer 1 — Yes, we can make a custom texture pack. Three tiers.

### Tier 1 — The campus material pack (the real win)

Not a "Minecraft resource pack" — a **project-owned PBR library built from photographs of
the actual campus.** Because the materials are ours, brick is *this* brick, paint is *this*
paint, and the paving is the paving a visitor actually walks on. This is the single
cheapest route to "genuinely real" that exists, and it needs no new software.

Target: **12–16 materials**, which covers almost everything visible:

| # | Material | Where it goes |
|---|---|---|
| 1 | Red brick, running bond, saturated | Every academic block |
| 2 | Red brick, weathered / recessed mortar | Older 1969 blocks (B06) |
| 3 | Painted plaster, cream | Admin, corridor interiors |
| 4 | Painted plaster, white | Vivekanand, newer blocks |
| 5 | Plaster, patched and stained | Anywhere aging is visible |
| 6 | Asphalt road | Main Avenue, city context |
| 7 | Concrete, plain | Kerbs, plinths, stairs, terraces |
| 8 | Stone paving, sandstone slabs | Gate plaza, approach |
| 9 | Brick paver, red | Walkways |
| 10 | Black-and-white kerb paint | Avenue edge, **verified in `reference-images/02/05`** |
| 11 | Red garden edging | Planted beds by the brick wall — **a separate element from the kerb** |
| 12 | Terracotta roof tile | The pitched roofs the 2021 video proves exist |
| 13 | Steel, painted dark | Railings, mullions, gates |
| 14 | Steel, galvanised/raw | Pipes, workshop sheet |
| 15 | Glass, tinted (blue-grey) | Curtain walls, B09 canopy |
| 16 | Grass / lawn | Lawns, sports field |

Each ships as: base colour, normal (OpenGL), roughness, ambient occlusion, height.
Optionally a packed **ARM** (AO / Roughness / Metalness in RGB).

### Tier 2 — Trim sheets

One texture sheet containing strips of *detail geometry*: window surrounds, banding,
parapet caps, skirting, gate scrollwork, coping, cable conduit.

Why this matters more than it sounds: with a trim sheet, **the whole kit shares one
material.** That means better batching, texel density stays uniform by construction, and
we can add detail to any building by cutting geometry and sliding its UVs onto a different
strip — no new texture, no new draw call. This is the standard trick for making a modular
kit not look modular, and it is exactly what the campus's repeated brick band mouldings
want.

### Tier 3 — Decals

Small transparent quads stuck onto surfaces: notice boards, the SBI ATM sign, murals, the
"J.C. BOSE UNIVERSITY" lettering, wall stains, poster remnants, "no parking" stencils.

Decals are how we get **signage fidelity without modelling signage**, and the 2021 footage
already gave us legible lettering on the gate board. One decal atlas, one draw call.

---

## 3. Answer 2 — Yes, our own building mockups

"Mockup" here means a **modular kit of parts, measured from the real campus**, not a
one-off hand-sculpted mesh per building. The industry workflow is settled:

> **Lock three decisions before the first mesh exists: the grid module, the pivot
> convention, and the texel-density target.** Everything afterwards is assembly.

For us, derived from what the footage and stills show:

| Decision | Our value | Why |
|---|---|---|
| **Grid module** | **400 × 400 mm** footprint, **3000 mm** storey height | Clean multiples of the real brick course and a typical Indian institutional storey; stairs and ramps then align by arithmetic instead of by eye |
| **Pivot** | Bottom-left corner of the module, on the floor plane | Every piece snaps. No per-piece offsets to remember |
| **Texel density** | **512 px/m** for buildings, **1024 px/m** for G1 and the B09 entrance | The documented targets: 512 px/m standard environments, 1024 px/m close-quarters first-person. We are first-person, so the two pilot subjects get the higher one |

The starter kit is about a dozen pieces, and it maps almost 1:1 onto the campus's actual
architectural vocabulary:

```
Floor tile · Wall · Wall+window · Wall+door · Inner corner · Outer corner
Pillar · Beam/band trim · Parapet cap · Stair flight · Ramp · Balcony rail
```

Then a **second-UV-channel workflow** for the things that must stay globally continuous
while the wall tiles: brick banding, painted dado, floor line. In that workflow the walls
carry two UV sets — UV0 at correct texel density for the tileable brick, **UV1 filling a
single tile** so a band or stain runs across a whole facade without repeating.

> This is why keeping `uv1` through the optimiser (`7262a85`) mattered beyond lightmaps.
> It is the same channel. Trim continuity, painted bands, and baked GI all live there.

Each of `B01`–`B23` then becomes a **specification, not a sculpture**: storey count, bay
count, which kit pieces, which material variant. `campus2026.ts` holds the numbers;
`BuildingKit.ts` assembles them.

---

## 4. The photo → PBR pipeline (ours, headless, no subscriptions)

Adobe Substance 3D Sampler does this commercially. We can own it: **numpy + OpenCV +
Pillow are already installed here**, and the algorithm is well understood.

```
photo (flat-on, overcast-lit)
      │
      ├─ 1. perspective-correct to a square, from 4 measured corners
      ├─ 2. crop to the pure-texture region (no sky, no edge, no shadow)
      ├─ 3. de-light — divide out the low-frequency luminance gradient
      │       (large-kernel blur, divide, renormalise) → base colour
      ├─ 4. make tileable — offset by half, feather the cross seam
      │       (or mirror-blend / graph-cut; offset+feather is enough for brick and paving)
      ├─ 5. height  = high-pass of luminance after de-lighting
      ├─ 6. normal  = Sobel slopes of height → RGB (OpenGL convention)
      ├─ 7. roughness = inverse of local contrast, clamped, then hand-corrected
      └─ 8. AO      = curvature/cavity from height, multiplied into the crevices
```

**What this produces honestly:** a *plausible* normal and roughness from one photograph —
an approximation, not a measurement. Base colour and AO-derived cavity detail are solid.
Roughness is the weakest estimate and always needs a hand pass. That is a fair trade for
owning the pipeline outright and never depending on a subscription.

**Where AI genuinely helps, and where it lies:** Real-ESRGAN `x4v3` (~5 MB) is a legitimate
offline upscaler for a 720 px phone photo before map derivation. It does **not** recover
brick detail that was never recorded. Keep the originals as evidence; keep enhanced copies
clearly separate. **Upscaling never substitutes for a better photograph.**

---

## 5. Runtime side — what changes in the renderer

| Change | Detail |
|---|---|
| **Fix texel density** | One constant: `PX_PER_METRE = 512`. Every material computes `repeat = realSize_m × 512 / texturePx` instead of a hand-picked pair. Rounds to integers so tiling stays seamless |
| **Use the ARM maps we already ship** | `asphalt_02_arm_1k`, `concrete_floor_02_arm_1k` and 3 more are vendored and unloaded. Unpack AO→`aoMap`, roughness→`roughnessMap`, metalness→`metalnessMap`. Free quality, currently thrown away |
| **`color` discipline** | `material.color` **multiplies** the map. On a mapped material it must stay `0xffffff` unless deliberately tinting. Every "make it more saturated red" fix belongs in the texture, not the multiplier |
| **KTX2 / Basis** | JPEG is compressed on disk and fully decoded in VRAM: a 2048² PNG is ~21 MiB with mipmaps. KTX2 stays compressed, 4–8× less VRAM. **UASTC** for normal and hero maps, **ETC1S** for base colour. This is Part 4 work but the texture pack should be authored with it in mind (power-of-two, no odd sizes) |
| **Texture arrays for material variants** | 12 brick variants as one `DataArrayTexture` = one bind, one material, GPU picks the layer per surface. Kills the "every variant is a new draw call" problem |
| **Height-blend for pavement** | The dirtier trick that makes ground read as real: blend two paving materials by height instead of alpha, so grime sits *in* the joints rather than as a translucent film |

---

## 6. Phases 3–5, in full

These are the three phases between "it builds and boots" and "we judge whether the
realism target is met." Each has an acceptance criterion, so none of them can drift.

### Phase 3 — Physical scale and materials

**Goal:** every surface has a consistent, physically meaningful texture scale, and the
placeholder surfaces are gone.

Do, in order:
1. Add `PX_PER_METRE` and a `texelRepeat(realWidthM, realHeightM, texPx)` helper to
   `MaterialLibrary`. Add a `USER_DATA` convention on meshes (`surface: 'brick'`,
   `sizeM: [4.2, 3.0]`) so batching can compute repeats rather than trusting hand values.
2. Load the 5 unused ARM sets. Unpack AO/roughness/metal.
3. Set `color: 0xffffff` on every mapped material; move the actual colour intent into the
   carpet texture or a documented tint list.
4. Replace the ~14 flat-colour materials on the pilot subjects with real maps from the
   pack (or, until the photos arrive, with correct multi-channel generics).
5. Build the tileable brick + paving sets from the **existing 89 reference stills** — they
   are only 1k crops, but they beat a wrong generic.

**Acceptance:** brick course height measures the same on G1, B09 and B12 at the same camera
distance. No material has a hand-picked `repeat` tuple.

### Phase 4 — Light

**Goal:** shadows resolve at architectural scale, and the sky is North Indian.

Do:
1. Build the custom texture pack's material maps in parallel (Phase 3 feeds this).
2. Replace the pastoral HDRIs with an **overcast urban** sky — either captured on the visit
   (a 360 pano of the campus sky is 30 s of work) or a CC0 Poly Haven overcast set.
3. **Tighten the shadow region:** one 2048² map over ~450 m is 22 cm/texel before
   filtering. Add a cascaded or camera-following shadow camera covering ~80 m around the
   player, and let distant geometry fall back to baked AO. Do not just raise the map size.
4. Add the **decal atlas** (signage, murals, stains) for the pilot subjects.

**Acceptance:** a door frame casts a shadow with a resolvable edge at 10 m. No
flat-coloured "plastic" material is visible within 20 m of the pilot subjects.

### Phase 5 — Baked indirect light, one subject

**Goal:** decide, with evidence, whether baked GI earns its pipeline cost.

Do:
1. **`uv1` survives batching** ✅ done (`7262a85`)
2. Headless Blender: one building → second UV channel (lightmap packing) →
   `bpy.ops.object.bake(type="COMBINED")` with direct+indirect+diffuse+emission on and
   **glossy OFF** (baked glossy breaks the moment the camera moves) → OpenImageDenoise →
   WebP atlas.
3. In three.js: `MeshBasicMaterial` + `toneMapped:false`, `texture.channel = 1`,
   `NoToneMapping` at the renderer, `export_lights=false`.
4. A/B render the same three viewpoints: real-time only vs. real-time + baked indirect.
5. Archive the result, not just the opinion.

**Acceptance:** a written verdict with side-by-side images, and a decision on whether Phase
5 expands to the whole campus — *and* a documented strategy for how baked light coexists
with Sun/Sunset/Night and with wall destruction, since breaking a wall invalidates its
bake.

**Deliberately excluded from Phase 5:** baked *sun shadows*. Only indirect bounce. Sun
shadows must stay real-time, because the time-of-day states and the destruction system both
need to move them.

---

## 7. What I can start now, without the visit

| Work | Blocked on capture? |
|---|---|
| `PX_PER_METRE` + texel-repeat helper, ARM unpacking, `color` discipline | **No — start now** |
| Tileable material sets from the 89 existing stills | No |
| Modular kit skeleton (grid, pivots, 12 pieces) using `campus2026.ts` numbers | No |
| Shadow cascade + overcast HDRI swap | No (HDRI is a placeholder that improves either way) |
| Bake pipeline scaffolding, run on a placeholder building | No |
| **True campus materials** (brick, plaster, paving, paint) | **Yes — needs `MAT/` from the visit** |
| G1 geometry photo-match | **Yes — needs `ARCH/` + `RECON/`** |

---

## 8. Risks, stated plainly

- **Photograph-derived roughness is a guess.** It will look wrong on anything wet, polished
  or glazed. Those get hand-authored values instead.
- **Tileable brick from a 1k phone crop will repeat visibly** on a 30 m facade. That is what
  the second UV channel, macro-variation shader (already written — `applyAntiTilingGroundShader`)
  and per-building decal stains are for. It will not be invisible; it can be unnoticeable.
- **The modular kit will look modular** if texel density drifts. One bad piece at the wrong
  density advertises every seam in every screenshot. This is the failure mode to watch.
- **KTX2 requires a toolchain** (KTX-Software / BasisU CLI) that is not installed here yet.
  Authoring must stay power-of-two so it can be converted later without a re-export.
