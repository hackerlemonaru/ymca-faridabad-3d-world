# Tooling research and what came of it (2026-11-19)

Searched for fixes to the two things actually blocking quality and speed: the GPU refusing to
give the world a WebGL context, and 96 trees that read as bare black poles. Every claim below
was then tested on the laptop, not assumed.

## 1. The GPU fix

Three sources pointed at the same class of bug: **Chrome 142+ removed the D3D11on12 ANGLE
backend from `about:flags`**, and contexts that used to survive now get lost on Windows
(Chromium issue 465176577; Microsoft's engineer in that thread gives the command-line
equivalent, `--use-angle=d3d11on12`). A separate write-up for headless capture noted that
`--use-gl=angle --use-angle=gl-egl` reaches the GPU where the default headless path gives
SwiftShader.

Measured on this machine, in a bare page:

| backend | renderer reported | usable |
|---|---|---|
| `--use-angle=swiftshader` | ANGLE (Google, Vulkan, SwiftShader) | software, maxTex 8192 |
| `--use-angle=d3d11` | ANGLE (AMD, Radeon RX 5500M, D3D11) | context, then **lost** on world boot |
| `--use-angle=d3d11on12` | reports **no WebGL context at all** | world still boots, slow |
| `--use-gl=angle --use-angle=gl-egl` | SwiftShader | no gain |
| **`--use-angle=vulkan`** | **ANGLE (AMD, Vulkan 1.4.315 (Radeon RX 5500M), AMD proprietary driver), maxTex 16384** | **stable, boots the world** |

**Vulkan is now the capture default** (`HARDWARE_GL=1` in `render_shots.ps1`).

Honest result: world boot drops from **156 s to ~28 s**, and the screenshot round trip from
~45 s to ... still ~35 s, because `gl.readPixels` on a 900x520 frame is a synchronous stall
and dominates a single still. The GPU pays off on **many frames and on video**, not on one
image. Software remains the fallback (`HARDWARE_GL=0`) and still works.

## 2. The trees

Two separate faults, one of them invisible until the other was fixed:

1. **The foliage cards were 404.** `VegetationLibrary` loads
   `game-assets/props/trees/<species>/card.png`; those files were missing from the workspace
   (lost in the earlier cleanup, and gitignored so git never had them). With no alpha card,
   every tree drew as a bare trunk. Recovered from the live HF Space — all three are real
   768x768 RGBA PNGs. **This is the "trees read as lines/poles" complaint, and it was a
   missing asset, not art direction.**
2. **96 trees, 6 species, one look.** The card system has no variation in silhouette.

For that, Poly Haven's CC0 model library is the right source — free API, no key:

```
https://api.polyhaven.com/assets?t=models&categories=trees     -> 20 models
jacaranda_tree   <- the gulmohar analogue (same spreading crown, same scale)
```

Gotcha worth recording: Poly Haven serves textures from a **different directory** from the
model, and only tells you where via the `include` map in `/files/<asset>`. Guessing
`.../1k/<asset>/textures/<name>.jpg` returns 404 for every file.

## 3. From 3.86 million triangles to a tree a browser can draw

`gltf-transform optimize` reported success and produced a **146 MB** file — its simplify step
skipped silently. Running the transforms explicitly, and measuring each one:

| step | size | triangles |
|---|---|---|
| raw `jacaranda_tree_1k.gltf` | 214.6 MB | **3,863,832** |
| `weld` | 210.6 MB | — |
| `simplify --ratio 0.004 --error 0.02` | 8.8 MB | **35,851** |
| `resize --width/height 512` | 3.1 MB | — |
| `webp --quality 80` | **2.86 MB** | 35,851 |

A 19 m tall, 23 m wide mature tree at 0.93% of the original triangles. `tools/fetch_tree.ps1`
and `tools/simplify_tree.ps1` reproduce it. Installed at
`game-assets/props/trees/gulmohar/tree.glb`.

## 4. Installed

```bash
@gltf-transform/cli  4.5.1   # simplify / resize / webp / pack — the tree pipeline above
stats-gl             4.2.3   # real fps + draw-call + VRAM overlay, for the 60 FPS requirement
```

`stats-gl` is installed but not yet wired into the UI: measuring fps is the first step of the
Part 4 "60 FPS" work, and it should be read before anything is optimised.

## 5. What the research says to do next, in order of expected payoff

1. **`renderer.info.render.calls` is the number to watch.** Budget is ~100 draw calls on
   mobile, several hundred on desktop. This scene merges to **809 batches** already, so it is
   plausibly fine — measure before optimising.
2. **`THREE.LOD`** for distant buildings and trees: the biggest single win for an open world,
   typically 1.5-3x frame rate.
3. **KTX2/Basis textures** if VRAM becomes the limit — 4-6x less memory than PNG/JPEG.
   `gltf-transform` can emit them.
4. **WebGPU**: three r171+ ships it with automatic WebGL2 fallback, ~87% browser support.
   Out of scope for now, but it is the documented long-term answer to Chrome's WebGL
   context-loss churn.
5. **`matrixAutoUpdate = false`** on static geometry — free, and this world is almost entirely
   static.
