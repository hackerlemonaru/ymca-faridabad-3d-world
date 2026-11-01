# Shader / texture packs for sand, ground and buildings — the plan (not started)

Everything below is a proposal. Nothing in this file has been implemented.

## The core idea

Right now each surface is one `MeshStandardMaterial` with a tiling Poly-Haven diffuse,
normal and roughness map, plus a screen-space macro-variation shader
(`patchGroundMaterial` in `MaterialLibrary.ts`). That is why surfaces still read as
*repeating texture* up close and as *flat paint* at distance. Three packs, one per scale:

| pack | fixes | scale |
|---|---|---|
| **Ground pack** | dust, sand, gravel, brick paving, asphalt, concrete, mud, paving joints | 0.5–50 m |
| **Building pack** | render/plaster, exposed concrete, brick, stone plinth, painted bands, weathering | 0.1–20 m |
| **Detail pack** | sand grain, aggregate in concrete, cut edges of kerbs, moss in joints | 0.01–0.5 m |

## 1. Ground / sand pack

**What is wrong now:** the earth is a single albedo with blotchy macro noise. Faridabad
in October is pale aeolian dust over compacted earth, so the surface should have three
things the current one lacks: a *grain* layer, a *wind-ripple* normal, and *tracks*.

Proposal:

* **Layered material, not a bigger texture.** Diffuse at 1k, repeated, plus a second
  set at 1/8 the tiling rate blended in the shader (this is already half-built: the macro
  variation shader does the blend, it just needs a real second map rather than noise).
* **Grain specular.** Sand has a salt-and-pepper sparkle at grazing angles. That is a
  high-frequency roughness jitter, not a normal map — implement as a screen-space
  derivative-based roughness perturbation. Cheap, and it is the single strongest
  "this is real sand" cue.
* **Wind ripples.** A directional normal layer, 3–6 cm wavelength, aligned to the
  prevailing wind per-zone. Breaks the tiling completely at close range.
* **Tracks and wear.** Tyre ruts and footfall paths as *masks painted by code* along the
  road edges and the paths students actually walk, not random decals. Currently we scatter
  random decals, which is why the black blotches appeared.
* **Dust film.** A view-dependent dust layer that accumulates on up-facing normals
  (fine for ground, essential on kerbs and low walls) — vertex AO plus `normal.y` weight.
* **Puddles as roughness, not geometry.** The three standing-water patches behind B12
  should be a roughness/specular mask on the ground material with a slightly darkened
  albedo, so they respond to the sky, rather than flat blue discs.

## 2. Building pack

**What is wrong now:** `renderTan` is one plaster texture on every face at one texel
density, so a 6-storey wall and a 1 m kerb get the same grain.

Proposal:

* **Per-face texel density** — pick world units per texel (target ~512 px/m) and set UV
  scale per object instead of per material. This alone fixes "the building looks plastic".
* **Weathering masks driven by geometry, not randomness:**
  * vertical damp streaks *under* window sills and coping (UV space: a gradient from the
    sill edge downward, modulated by a noise texture);
  * efflorescence/white bloom at the plinth where moisture rises;
  * dirt accumulation in the shadowed soffit of the canopy;
  * paint failure at corners and on the band edges.
* **Exposed concrete as its own material** — the stair tower, landings and fins are board-
  formed concrete with visible shutter lines and tie-rod holes, not painted render. The
  footage shows this difference clearly at 152–176 s.
* **Stone plinth**: the rubble band needs a *piece* map — individual stones with mortar
  recesses — none of which the current single texture implies.
* **Window grilles stay geometry** (they are now), but the glass needs a real interior
  pass: a dark interior box plus a faint screen-space reflection, so windows read as
  depth rather than as tinted panels.
* **Night pack**: emissive window masks per floor, a warm interior tint, and the entrance
  board lit from above — needed for Part 4's time-of-day anyway.

## 3. Detail / shared pack

* Sand grain, aggregate speckle in concrete, brick face variation, moss in paving joints,
  rust bleed on the chrome handrails at their fixings.
* Cut-edge material for kerbs and step nosings (a different, denser stone tone on the
  vertical face than the tread).

## Compression — this one also fixes a storage problem

Every texture is currently a 1k JPEG/PNG. Baking the same maps to **KTX2/Basis** with
proper mips cuts the 46 MB asset library to roughly a quarter and *loads faster*, which
matters for the Space and for the 60 FPS target in Part 4. Plan: a one-off offline bake
(`toktx`/`basisu`), KTX2 loader in the app, and keep the source images on the HF bucket
rather than in the repo.

## Order of work, when it starts

1. KTX2 bake + loader (unblocks everything, shrinks the repo).
2. Per-face texel density + the concrete/render split on B12 (biggest visual win per hour).
3. Ground pack layers: second diffuse octave, wind ripples, grain specular.
4. Weathering masks (sills, plinth, soffits).
5. Detail pack and night emissive.

Estimated: 1 and 2 are a day each; 3 and 4 are the bulk; 5 is finishing.
