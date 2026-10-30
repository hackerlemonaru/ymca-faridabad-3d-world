# Making a blocky world look real — and the truth about DLSS 5

_Written 2026-10-30. Two questions answered: how do Minecraft-style worlds become photoreal, and
can we run DLSS-5-style AI enhancement ourselves?_

---

## 1. What DLSS 5 actually is (and why we can't have it)

You called it "DDLS-5" — it's **DLSS 5**, and your instinct about it is right, but the mechanism
matters.

**What it is:** an unfinished build leaked in **August 2026** (via NBA 2K27); Nvidia shipped it
officially on **3 September 2026**, RTX 50-series only. It is not an upscaler. It is a
**neural renderer**: the engine draws a cheap approximation, then a generative model *re-shades the
frame* — inferring subsurface scattering on skin, anisotropic highlights on hair, micro-cracks on
brick, and indirect light the engine never computed.

**The numbers:** ~118 million parameters after an October 2026 slimming (down 24%), using **FP8/FP4
matrix ops that execute almost exclusively on 5th-gen Tensor Cores**. The Engadget hands-on found
it drops Control from 71 → 35 fps at 4K on an RTX 5070 Ti. It also has an **uncanny valley problem** —
reviewers described it as "like someone fed a still into Midjourney and asked for photorealistic."

**Why we cannot use it:**

| Blocker | Reality |
|---|---|
| It is a **Windows DLL hook** | Ours is a browser page |
| Needs **Tensor Cores** | No browser exposes them; WebGPU has no FP8/FP4 matrix path |
| Needs **per-frame neural inference** inside a 16.6 ms budget | It already halves framerate on dedicated silicon |
| Derived from a **leaked proprietary build** | Same class of problem as the GTA V port — dies in hours |

**But the idea is not wrong, and there are three legitimate versions of it.** See §4.

---

## 2. How a blocky world actually becomes photoreal

This is the real answer, and it is not one trick — it is a stack. Minecraft with shaders looks
photoreal because of **six specific things**, in order of impact:

### 2.1 Baked global illumination — the single biggest lever

**A static world does not need real-time lighting.** Ours is static. That means we can pre-compute
every light bounce offline and ship it as a texture.

The mechanism: unwrap a **second UV channel**, bake **Cycles COMBINED** (direct + indirect + diffuse +
emission, **glossy OFF** — baked reflections break the moment the camera moves), denoise with
OpenImageDenoise, save as WebP/KTX2, then in three.js set `material.lightMap` + `material.aoMap` with
`texture.channel = 1`.

> **Baked light looks expensive and costs essentially nothing at runtime.** A scene with zero
> real-time lights can look like a photograph.

The reference implementations confirm this: a headless Blender pipeline baked a Web scene so that
"the lamp glow, soft shadows and dust are all painted in by Cycles ahead of time," and shipped as a
Draco GLB + WebP atlases with the renderer set to `NoToneMapping` because the atlases were already
tone-mapped at bake time.

There is also a **browser-native** baker (`three-lightmap-baker`) that does GPU path-traced GI inside
the app — with a nice detail worth stealing regardless: **direct / indirect / AO separated**, so
you can re-bake *just AO* without re-tracing the whole GI when you only want to change the look.

**Our plan:** bake the whole campus once on Kaggle's free GPU (30 h/week), ship the atlases. This
alone will change the class of the render.

### 2.2 Ambient occlusion that reads as light, not dirt

Built-in SSAO looks like grime. **N8AO** produces contact shadows that read as light failing to
reach a corner. It is the difference between "procedural geometry" and "built object" — every
plinth, step edge, eave and wall-meets-ground junction picks up weight.

**Shipped this turn.** Live now.

### 2.3 PBR everywhere, consistently

Every surface needs albedo + normal + roughness + AO at consistent texel density. We already have 33
CC0 PBR sets. What we do not yet have is **KTX2 compression** (4–8× less VRAM) or per-zone texel
density consistency. That is a Part 4 job.

### 2.4 One good HDRI, and it does most of the ambient work

Ambient light from an HDRI is free compared to lamps. A North-Indian afternoon HDRI (Poly Haven,
CC0) does more for realism than a dozen point lights.

### 2.5 Post-processing, tuned not sprayed

Bloom (half-res), vignette, SMAA, one filmic tone map. Measured cost from 192 desktop trials: full
stack **+0.5 ms to +2.2 ms** at 1440×900. Affordable — but note the trap the research caught:
**bloom at zero intensity still costs 16 draw calls and produces a pixel-identical image.** So we
*remove* passes rather than zeroing them. That is implemented.

### 2.6 Anti-tiling

Already done on our ground: a shader that breaks the repeat pattern. This matters more than people
expect — visible tiling is the #1 giveaway of a procedural world.

---

## 3. What is already shipped this turn

`src/world/PostFX.ts` — live now:

```
RenderPass → N8AO → Bloom (half-res) → Vignette → ToneMapping(ACES) + SMAA
```

- **N8AO** at 16 AO samples / 8 denoise samples, full-res on the high tier
- **Bloom** half-resolution, threshold 0.92 — only genuinely bright things bloom
- **Vignette** — near-free lens realism
- **ACES filmic tone mapping applied once** (the renderer's own tone mapping is disabled, otherwise
  the image is double-mapped and washes out)
- **Three quality tiers** that *remove* passes instead of zeroing them
- Live tuning from the console

```js
const fx = window.__ymcaWorld.postFx;
fx.settings                  // { aoIntensity, aoRadius, bloomIntensity, bloomThreshold, vignette, exposure }
fx.tune({ aoIntensity: 3.1 });     // stronger contact shadow
fx.tune({ bloomThreshold: 1.15 }); // less bloom
fx.applyTier('low');               // for a weak laptop
```

---

## 4. Three legitimate versions of "a small AI model at startup"

### 4.1 Real-ESRGAN in the browser via WebGPU — real, but wrong place

It genuinely works: **ONNX Runtime Web** runs **Real-ESRGAN** in a Web Worker on WebGPU, with a WASM
fallback, tile-based so 4K inputs fit in memory. There are live tools doing exactly this. Model sizes:
`realesr-general-x4v3` ~5 MB, `x4plus` ~67 MB.

**Why we should not run it per-frame in the game:** it is a per-image model. At 60 fps you have
16 ms; a 64 MB ESRGAN pass on a 1080p frame is 10–50 ms on desktop GPU and far worse on integrated.
It would tank the framerate to make an image that is *already* being rendered at native resolution.

**Why we SHOULD run it offline:** to upscale our reference photos and small textures once, at build
time, and ship the better asset. That is a real quality win with zero runtime cost.

### 4.2 Use AI to author the assets, not the pixels — the highest-value use

- **Real-ESRGAN offline** → upscale the 33 walkthrough stills and any small texture to 4× before
  measuring colour and detail from them.
- **Hunyuan3D on Kaggle** → generate the hundreds of missing props.
- **Gemini vision** → extract facade specs so proportions are measured, not guessed.

This is where AI genuinely moves the needle for us, because our problem is **asset quality**, not
**pixel reconstruction**. We are not running a 2013 engine with flat textures; we are authoring from
scratch and can simply author better.

### 4.3 Frame-rate-adaptive resolution — the honest local analogue

The thing DLSS actually does that matters for playability is: render fewer pixels, reconstruct
more. The browser-native version is **dynamic resolution scaling + TAA**, no ML required:
drop the internal render resolution when the frame budget is blown, upscale with a good filter, let
SMAA/TAA clean it up. Cheap, works everywhere, no 64 MB download.

I would implement this in Part 4 for the 60 FPS target rather than pretend we can run neural
rendering.

---

## 5. Priority order (what to do next, highest realism per hour)

| # | Action | Cost | Impact |
|---|---|---|---|
| 1 | **Bake GI lightmaps** for the whole campus on Kaggle GPU | Free | ★★★★★ changes the class of the render |
| 2 | **KTX2** every texture (+ Meshopt geometry) | Free | ★★★★ VRAM 4–8× down, frees budget for AO/bloom |
| 3 | Bake **AO only** at higher resolution than the GI, separate channel | Free | ★★★★ crisp contact shadow |
| 4 | Per-zone texel-density pass | Free | ★★★ kills visible tiling |
| 5 | Real-ESRGAN offline on reference stills | Free | ★★★ better input → better model |
| 6 | Dynamic resolution scaling + TAA | Free | ★★★ hits 60 fps on mid hardware |
| 7 | Volumetric light shafts (sun through trees) | Cheap | ★★★ huge perceived realism |
| 8 | Planar reflection on the library glass + bank ATM glass | Cheap | ★★ |
| 9 | Wet-ground / puddle response after rain preset | Cheap | ★★ |

---

## Sources

DLSS 5 leak, architecture, FP8/FP4 Tensor Core dependency, uncanny valley:
[1](https://innotechinsider.com/gaming/nvidia-dlss-5-leak-neural-rendering-modding/) [2](https://www.engadget.com/2246658/early-leak-of-nvidia-dlss5-has-an-uncanny-valley-problem/) ·
Official September 3 launch, 118M params, RTX 50 exclusivity:
[3](https://tech-insider.org/nvidia-dlss-5-siggraph-2026/) [4](https://tbreak.com/nvidia-dlss-5-neural-rendering-explained/) ·
Baked lightmaps for three.js + the "bake COMBINED with glossy off" rule:
[5](https://dev.to/heygalatea/how-to-export-blender-to-threejs-bake-gltf-draco-and-load-4ac9) [6](https://www.utsubo.com/blog/threejs-best-practices-100-tips) ·
Browser-native path-traced lightmap baker with direct/indirect/AO split:
[7](https://github.com/Ibrahim-3d/three-lightmap-baker) ·
Post-processing cost measurements + the zero-intensity bloom trap:
[8](https://digitalgarden.si/blog/threejs-postprocessing-cost-per-pass/) ·
N8AO and effect merging:
[9](https://gexpsoftware.com/resources/best-libraries-for-threejs) ·
Real-ESRGAN on ONNX Runtime Web / WebGPU, model sizes:
[10](https://hcodx.com/tools/image-upscaler) [11](https://github.com/isixe/bg2x)
