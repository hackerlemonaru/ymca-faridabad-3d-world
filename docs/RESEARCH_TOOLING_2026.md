# Tooling & texture research — what we can actually run in the VM

**Date:** 2026-11-02
**Scope:** find tools that run headlessly on our VPS / sandbox and can lift the campus from
"modelled" to "photographed". Every claim marked ✅ **verified** was tested on our own
machines in this session, not read in an article.

---

## 1. Bottom line

1. **Our render side is not the bottleneck — our texture side is.** Every surface in the
   build is currently a 256 px canvas I generated in TypeScript. That is why walls read as
   painted cardboard at 5 m. Photoscanned 8K PBR libraries exist, are **CC0**, need **no API
   key**, and the download works from our VPS with `curl`. ✅
2. **The 360 footage cannot texture the buildings.** It is 3840×2160 equirect, i.e.
   10.67 px/degree. At 10 m a wall gets **61 px/m**; at 20 m, **31 px/m**. A 2K tiling
   texture on a 2 m repeat gives **1024 px/m**. The footage is ~17× too coarse for walls.
   ✅ measured. It *is* usable for close passes (< 5 m) — name plates, grilles, a hose reel.
3. **The two tools that change the outcome** both run with **zero GPU** on the VPS:
   **Blender 4.3 headless** (author + bake real PBR maps, decimate scanned trees) and the
   **CC0 scan libraries** (ambientCG + Poly Haven). Both ✅ verified installable/reachable.
4. **Poly Haven ships real photoscanned trees** — `jacaranda_tree`, `island_tree_01–03`,
   `pine_tree_01` — 3.68 M verts each with separate trunk/branch/leaf albedo+normal+ARM and
   a leaf alpha map. ✅ verified via API. That single asset class kills the "trees read as
   circles" problem.
5. **Not worth it:** full photogrammetry of the campus. The video is a walk-through, not a
   scan orbit; COLMAP needs 10–50× CPU time without a GPU and we have 6 vCPU.
   Worth it *only* for isolated props (one tree, the gate, a car).

---

## 2. What I verified, empirically

| # | Fact | How verified | Result |
|---|---|---|---|
| 1 | VPS capacity | `ssh` | 6 vCPU · 15 GB RAM · **292 GB free** · Ubuntu 24.04 |
| 2 | VPS ffmpeg | `ffmpeg -version`, `-filters` | **6.1.1**, `v360` filter present ✅ |
| 3 | VPS has no GPU | `lspci` | virtual VGA only — **no CUDA, software rendering only** |
| 4 | Sandbox is tiny | `nproc`, `free` | 2 cores / 1 GB, **no ffmpeg** → all heavy work must run on the VPS |
| 5 | Blender installable | `apt-get -s install blender` | resolves, Ubuntu noble **4.3.2** ✅ |
| 6 | COLMAP installable | `apt-get -s install colmap` | resolves, **3.10** ✅ (CPU-only) |
| 7 | Software Vulkan for GUI-in-headless tools | `apt-get -s install xvfb mesa-vulkan-drivers vulkan-tools` | resolves (lavapipe) ✅ |
| 8 | Matting library | `pip download rembg --no-deps` | **rembg 2.0.86** wheel ✅ (ONNX Runtime, CPU) |
| 9 | ambientCG API | `curl` full_json q=plaster | **200**, 35 hits; zip contains Color + NormalDX + NormalGL + Roughness + Displacement + AO(ARM) + .blend/.mtlx/.usdc, **1K–16K** ✅ |
| 10 | ambientCG download | `curl` + `unzip` | `Concrete034_1K-JPG.zip`, **3.66 MB**, 10 files ✅ |
| 11 | Poly Haven API | `curl` assets?t=textures&c=plaster | **200**, 33 plaster/stucco sets ✅ |
| 12 | Poly Haven files API | `curl files/plastered_wall` | per-map URLs at 1k–8k; 8K diffuse = **30.9 MB** ✅ |
| 13 | Poly Haven models | `curl assets?t=models` | **521 models, 42 plant/tree** ✅ |
| 14 | Scanned tree weight | `curl files/jacaranda_tree` + gltf parse | **3.68 M verts, 208 MB bin**, 9 textures, 3 materials ✅ → must be decimated |
| 15 | Our video spec | `ffprobe` on `/root/video/IMG_3078.mov` | **3840×2160, 231.2 s, 30 fps, 6931 frames, 16.04 Mbps H.264** ✅ |
| 16 | Renderer version | `package.json` | three **0.186.1** (KTX2Loader, DRACO, splat support all present) ✅ |

### 2.1 The measurement that should drive the whole texture plan

Equirect 3840 px over 360° → **10.67 px/deg → 611 px/rad**. Texel density of a surface at
distance `d` is therefore `611 / d` px per metre:

| distance to surface | px/m | verdict |
|---|---|---|
| 3 m | 204 | good — usable as a texture |
| 5 m | 122 | good |
| 8 m | 76 | marginal |
| 10 m | 61 | reference only |
| 15 m | 41 | reference only |
| 20 m | 31 | colour sampling only |
| 30 m | 20 | colour sampling only |

So: **use the footage to *measure* (proportions, colour, layout, element inventory) and to
*crop props* at close range. Use CC0 scans for the surfaces themselves.** That is the split
that has been missing — I've been doing the exact opposite: eyeballing proportions from
frames and inventing the surfaces.

---

## 3. The tool stack, tiered

### Tier 0 — plumbing (must do first, ~1 day, no GPU)

| Tool | Purpose | Command that works |
|---|---|---|
| `curl` + `jq` | pull CC0 material sets | `curl -sL -A 'ymca/1.0' "https://ambientcg.com/get?file=Concrete034_4K-JPG.zip" -o c.zip` |
| ambientCG v2 API | search + resolve download links | `https://ambientcg.com/api/v2/full_json?type=Material&q=plaster&limit=50&include=downloadData,previewData,tagData` |
| Poly Haven API | search + per-map URLs | `https://api.polyhaven.com/assets?t=textures&c=plaster` → `https://api.polyhaven.com/files/<id>` |
| KTX-Software `ktx` CLI | compress to GPU formats for three.js | `ktx create --format R8G8B8A8_SRGB --encode basis-lz in.png out.ktx2` |
| three `KTX2Loader` | ship compressed, ~200 KB transcoder | `new KTX2Loader().setTranscoderPath('/basis/').detectSupport(renderer)` |
| `toktx` → unified `ktx` | note: `toktx` is superseded by `ktx create` in KTX-Software 4.4.x | — |

Delivery rule: **ETC1S for colour maps, UASTC (+zstd) for normal/roughness.** Keep mips.
Never ship 8K PNG to a browser.

### Tier 1 — authoring on CPU (the workhorse)

**Blender 4.3 headless, Cycles CPU.** ✅ installs from apt.
- Build a *procedural* material graph (plaster with rain-streaks, terracotta tile band, dusty
  concrete, rusted steel) and `bpy.ops.object.bake()` it to real PBR maps — this is how you
  get "worn plaster that is not the same tile 40 times".
- Also the only realistic way to **decimate + re-bake the scanned trees** (3.68 M → 40–80 K
  tris with a 2K atlas) and to generate LODs.
- Bake types: `DIFFUSE` (colour only, no lighting), `ROUGHNESS`, `NORMAL`, `AO`,
  `EMIT` (channel pass-through). 16-bit for normals/displacement.
- Runs with `blender -b file.blend -P script.py`, no display needed.

**Material Maker 1.5 (MIT).** Node-based procedural materials with a **reintroduced CLI**
(`material-maker --headless ... --resolution 4096`). Needs Godot 4.5's rendering device, so
it runs under `xvfb-run` on Mesa **lavapipe**. ⚠️ verified by a third-party CI report
(12 graphs, ~3 min 10 s, byte-identical repeats), *not* by us yet — treat as "try, with
Blender as the fallback". Blender can do everything it does; MM is nicer for tiling graphs.

### Tier 2 — photo → material (this is how we get *this* campus's look)

| Step | Tool | Runs on | Note |
|---|---|---|---|
| Rectify a planar facade | any 4-point homography (`cv2.findHomography`) | VPS (pip `python3-opencv`) | walls are planes — **no SfM needed** |
| Segment / matte objects | **rembg** (isnet/bria) or SAM2 | VPS CPU | for tree cards, grilles, name plate cut-outs |
| De-light a photo crop | low-frequency luminance divide, or Houdini-Labs-style "delight" | VPS Python | removes the baked sun/shadow so the texture relights properly |
| Height → normal/roughness | Sobel / DeepBump | VPS CPU | cheap, good enough for plaster |
| Bespoke PBR from text or photo | **StableMaterials** (diffusers, tileable, outputs basecolor+normal+height+rough+metal, LCM 4-step) | **Colab T4** | Apache-ish research licence, check before shipping |
| Highest-quality PBR per object | **Material Anything** (CVPR-2025, triple-head diffusion, UV-refined) | **Colab T4/A100** | code is MIT but heavy; only for hero assets |

The two AI lines are *optional*. The VM-only line (homography + rembg + delight + Sobel)
already produces genuinely good facade textures **of the actual building**, because we only
need a few square metres of it.

### Tier 3 — vegetation (biggest single win for "looks real")

- **Poly Haven scanned trees, CC0**: `jacaranda_tree`, `island_tree_01/02/03`, `pine_tree_01`,
  `fir_tree_01`, plus ground-cover/grass/fern. Real trunks, real branch structure, real leaf
  cards, separate albedo/normal/ARM per part, `leaves_alpha` for the cut-out.
  Jacaranda is *exactly* the kind of tree standing in that quadrangle.
- Pipeline: download 1K gltf → Blender decimate to 40–80 K tris + 2K atlas → KTX2 → three.
  Raw file is 208 MB / 3.68 M verts, so **decimation is mandatory**, not optional.
- 3 LODs per species (near / mid / card-only billboard for distance) + wind vertex shader.

### Tier 4 — reconstruction, if we want the "wow" (optional, GPU or long CPU)

```
equirect .mov ──ffmpeg v360=e:flat:h_fov=90:v_fov=90:yaw=N:pitch=N:w=1536:h=1536──► cubemap faces
      └─► COLMAP automatic_reconstructor (CPU: ~30 min / 600 images per field reports)
            └─► Brush (Rust/wgpu splat trainer — no CUDA required, trains in-browser too)
                  └─► .spz / compressed .ply ─► three.js splat renderer (r186 native)
```
- Honest read: our 231 s video is a **walk-through**, not an orbit. Coverage of any single
  object is a few seconds of parallax. Realistic targets: **one tree, the gate, a parked
  SUV, the Mother Dairy kiosk** — as hero props dropped into the modelled world. Not whole
  buildings, and definitely not the campus.
- `v360` → cubemap is required because COLMAP has no equirectangular camera model. ✅

---

## 4. Options ranked (effort vs. payoff)

| # | Pipeline | Runs where | Effort | Realism gain | Verdict |
|---|---|---|---|---|---|
| **A** | CC0 scanned PBR + measured colour grade + baked AO + decal grime layer | **VPS only** | 3–4 days | ★★★★★ | **DO THIS FIRST** |
| **B** | Scanned trees, decimated, KTX2, 3 LODs + wind | **VPS only** | 1–2 days | ★★★★★ (kills "circles") | **DO SECOND** |
| **C** | Photo crop → rectify → delight → PBR for *this* building's distinctive bits (name plate, grille, plinth tile, hose-reel cabinet, door) | VPS only | 1 day | ★★★★ | **DO THIRD** |
| **D** | StableMaterials on Colab for campus-specific Indian plaster / terracotta / paver variants | Colab T4 (free) | 1 day + queueing | ★★★ | Do after A–C, for the odd material the libraries lack |
| **E** | Photogrammetry / splat of hero props from the 360 videos | Colab or overnight VPS | 3–5 days | ★★★★ on 4 objects | Only after A–C, as a showcase |
| **F** | Full AI image-to-3D of buildings (Meshy/Tripo/TRELLIS/Hunyuan3D) | cloud | 1 day | ★✩ (blobby, wrong topology) | **Reject** — architecture is planar; these tools hallucinate |

---

## 5. Asset budget for the web (because 8K PNG will melt the browser)

| Thing | Raw | Ship as |
|---|---|---|
| Wall/plaster set | 3 × 8K JPG ≈ 90 MB | 1K–2K **KTX2 ETC1S** for colour, **UASTC** normal ≈ 1–3 MB total |
| Terracotta/pavers/brick | 4K | 2K KTX2 |
| Truck/branch/leaf of one tree | 208 MB bin | 40–80 K tris + 2K KTX2 ≈ 4–6 MB |
| Whole material library | — | a few hundred KB per material, **served from the HF bucket**, never committed (workspace is capped at 128 MB) |

Rule of thumb: **ETC1S colour / UASTC normal**, mips generated at encode, `detectSupport()`
before load, and `--convert-texcoord-origin bottom-left` for standalone maps because three
cannot `flipY` a compressed texture.

---

## 6. Licensing (checked, so this cannot bite later)

| Source | Licence | Commercial | Attribution | Status 2026 |
|---|---|---|---|---|
| Poly Haven textures/HDRIs/models | **CC0** | yes | none | free, no key ✅ |
| ambientCG | **CC0** | yes | none | free, no key, 1K–16K ✅ |
| 3DTextures.me | CC0 | yes | none | 1,300+ sets, no API |
| ShareTextures | CC0 | yes | none | 1,700+ |
| cgbookcase | CC0 | yes | none | small, curated |
| Quixel Megascans | Fab Standard | yes | none | **no longer free** — only ~1,500 free assets on Fab; free-for-UE-only claims are licence traps |
| Material Maker | MIT | yes | — | free |
| Blender | GPL | output is yours | — | free |
| rembg | MIT (+ model licences: u2net Apache / isnet / bria-rmbg **non-commercial**) | depends on model | — | use **isnet-general-use** or u2net for commercial safety |
| StableMaterials | research release on HF — **verify before shipping** | — | — | use outputs as *reference*, or bake our own |
| Brush / COLMAP / OpenMVS | Apache-2.0 / BSD / AGPL | yes | — | note OpenMVS is AGPL — fine for internal use, a problem if we redistribute binaries |

---

## 7. Recommended next actions, in order

1. **Build `tools/texfetch.py`** (VPS): ambientCG + Poly Haven search → download 2K–4K sets →
   write a `materials.json` manifest with licence + source URL per material. ~2 h.
2. **Define the campus material palette** — ~18 materials: white plaster (clean/worn/heavily
   stained), terracotta tile band, red brick, brick pavers, concrete slab, asphalt, painted
   steel, rusted steel, aluminium, matte glass, dark timber, soil, lawn, gravel, granite,
   roof waterproofing. Match each to a CC0 set, then **colour-grade to the measured video
   colours** so the building still reads as *this* building. ~1 day.
3. **Add a grime/decal layer** on top of the tiling: rain streaks under every sill, algae at
   grade, patch repairs, cable runs. This is what makes walls stop looking like wallpaper —
   more than resolution does. ~1 day.
4. **Trees**: decimate + atlas + LOD the 4–5 Poly Haven species in Blender headless, KTX2,
   wind shader, and replace the current clump canopies. ~2 days.
5. **Photo-cut props** from the 360 at close range (name plate, window grille, hose reel,
   tiled plinth course) — rectify, delight, insert as decals. ~1 day.
6. **Only then** the Colab extras (StableMaterials variants, one splat hero prop).

That order means the *next* Vishwakarma pass is not another geometry guess — it is a
re-material with real scans, real trees and real grime, judged against the footage.

---

## 8. What this still will not fix (be honest)

- **Silhouette complexity.** Real buildings have 20 000 tiny breaks in the wall that we model
  as 20 boxes. Textures help; they don't add geometry.
- **People, dogs, parked bikes, litter.** The campus is alive; a static world reads as a
  model. Even 10 low-poly people + 3 dogs + a scooter change the read enormously.
- **Light.** Our sun is a directional light plus AO. A real 40-minute-old-afternoon
  (warm, low, long shadows, bounced light off paving) needs an HDRI + a proper sky model.
  We can extract a **real HDRI from the 360 video itself** — that is a cheap, high-value win.
- **The 231 s of footage only covers a fraction of the campus.** For the rest we are
  inventing to a plausible standard, not reproducing.
