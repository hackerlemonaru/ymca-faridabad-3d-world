# Photoscanned PBR pass — 2026-11-02

First pass of the plan in `reports/RESEARCH_TOOLING_2026.md`: replace the hand-drawn canvas
materials with real photoscans, and fix the tiling maths while doing it.

## What was built

| Piece | File | What it does |
|---|---|---|
| Palette fetcher | `tools/texfetch.py` | 22 CC0 material sets from ambientCG via the public API; keeps **albedo + normal(GL) + roughness**, converts to WebP, writes `meta.json` + `manifest.json` with a `tile_m` for each. Idempotent, per-material retry, no key needed. |
| Curation sheets | `tools/texcurate.py` | pulls the 1024 px preview of every candidate in a category into a labelled contact sheet, so a material is chosen **by eye** instead of by asset id. |
| Runtime library | `src/world/PbrTextures.ts` | loads the sets asynchronously from `game-assets/textures_pbr/`, applies them to `MaterialLibrary` keys, and exposes a **tag hook**: a building can set `mat.userData.pbrName = 'plaster_white'` on its own local material and the library takes it over. `pbrKeepColor` keeps a painted tint (the map multiplies the base colour, so maroon surrounds stay maroon but gain real surface detail). |
| World-scale UVs | `retileScene()` in the same file | **the actual tiling fix.** A BoxGeometry has 0..1 UVs on every face, so one `repeat` value cannot serve a 32 m facade and a 0.6 m column. This rewrites UVs in **metres** — one tile per `tile_m` on every face, at any size — so tiling is physically consistent and no texture has to be cloned per mesh. |
| Wiring | `src/main.ts` (step 4b) | after `campusBuilder.build()`, loads the palette, applies it, re-UVs, and logs `[pbr] N sets, N materials, N tagged, N meshes re-UV'd`. Failure-tolerant: a 404 leaves the canvas material in place. |
| IBL | `game-assets/textures_hdri/` | `citrus_orchard_road_puresky_1k.hdr` + `belfast_sunset_puresky_1k.hdr` (Poly Haven, CC0) re-fetched, so the render pipeline gets real image-based lighting instead of the flat-colour fallback. |

## Numbers

- 22 materials, **65.5 MB** of WebP as first encoded → **14.2 MB** after re-encoding to
  1024² albedo/normal at q84/q92 and 512² roughness. That is the shipping budget.
- Cost per texture request: ~40 KB–1.1 MB; the whole palette is smaller than one 8K JPG.
- Live bundle after the pass: **`assets/index-DixHHB3t.js`**, verified against the origin.

## VPS state (provisioned this session)

- Blender 4.3.2 (apt), COLMAP 3.10 (apt), `python3-opencv`, Xvfb + Mesa lavapipe, `jq`, `zstd`
- `rembg 2.0.86` + `onnxruntime` installed for matting
- `game-assets/` (textures_pbr + textures_hdri) copied to `/root/ymca/game-assets`, which is
  where Vite's `sharedAssetDirs` plugin looks, so VPS builds now render with real materials
  **and** real HDRI lighting.

## Seen in the v38 render

Paving, plinth band, timber door and wall plaster all carry real scan detail now. The wall
still streaks vertically under low sun — the normal map at `tile_m = 2.0` on a 3.55 m storey
is doing more work than the albedo. Next pass: drop the plaster tile to 1.5 m, add the grime
decal layer (rain streaks under sills, algae at grade), and only then judge the wall.

## Still to do, in order

1. **Trees** — decimate the Poly Haven scans (3.68 M verts → 40–80 K) in headless Blender,
   atlas to 2K, build 3 LODs, wind shader. Biggest remaining "looks real" win.
2. **Grime / decal layer** over the tiling.
3. **Photo-cut props** from the 360 (name plate, grille, hose-reel cabinet) via rembg + a
   homography rectify.
4. **Colab** (free T4): StableMaterials for campus-specific Indian plaster/terracotta
   variants; optional splat of one hero prop for the showcase.
