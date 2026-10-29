# YMCA Faridabad 3D World — Plan Recall + Free-Tier AI Stack Research

_Written 2026-10-29. Research halted per instruction. Everything below is either verified
against the repo as it stands at commit `bc25166`, or sourced and cited from live web
research in this session. Where sources conflict, the conflict is stated rather than
smoothed over._

---

## PART A — Where the plan actually stands

### A1. The four-part rebuild, as agreed

| Part | Scope | Status |
|---|---|---|
| **1** | Accurate ground + distinct real texture per zone, photo-accurate B01–B23 & G1–G4, exact-replica main gate door, canteen on B12 ground floor, varied trees, replica sports ground, better library, no invented content, correct girls' hostel compound | **In progress — 5th pass** |
| **2** | Rigged FPS hands, 9-slot hotbar, M67 grenade, shatterable glass, shootable lights, building damage, Voronoi wall destruction | **Blocked by your choice** ("Part 1 to a good standard, then Part 2") |
| **3** | PBR Indian vehicles, 6-coach Violet Line Metro at X ≈ −205, 300 m city context, 45+ rigged NPCs | Not started |
| **4** | 60 FPS optimisation, spatial WebAudio, Sun/Sunset/Night, deployment | Partly (day cycle + basic audio exist) |

**Standing rule: no missions, no quests, no invented content.** Sandbox only.

### A2. Honest completion estimate for Part 1

These are my estimates against the acceptance criteria, not vanity numbers.

| Sub-system | Done | What is missing |
|---|---|---|
| Ground & surface zones | **~70%** | 19 zones exist and are clipped against roads; per-zone *unique* real textures still not there — several zones share a material family |
| Building massing (B01–B23) | **~75%** | Footprints, heights, materials audited and non-overlapping; facade depth/detail is generic |
| Building photo-accuracy | **~35%** | The 1969 deep-recessed red-brick facades, white bands, signage and entrance details are approximations |
| Gate 1 exact replica | **~20%** | Biggest single gap in Part 1 |
| Roads & connectivity | **~80%** | 12 roads, all reachable from Main Avenue, verified by audit |
| Girls' hostel compound | **~65%** | Rebuilt this pass as a walled compound with G4; still needs your visual sign-off against the walkthrough |
| Vegetation | **~75%** | 114 trees, 6 species, hedges fixed this pass; still one canopy archetype per species |
| Landmarks & interiors | **~40%** | IOB bank interior and library reading room exist; auditorium, workshops, sports ground are shells |
| HUD / UI | **~55%** | Part 2 hotbar bug fixed; the rest of your "many bugs with UI" list is largely unaddressed |
| Performance | **~65%** | 739 draw calls / 364k tris after merge pass — fine, but nowhere near what Part 4 needs |
| **Part 1 overall** | **≈ 60%** | |

### A3. What shipped in the last three passes

- `SceneOptimizer` merges 16k meshes → 701 batches (739 draw calls).
- Zone-based ground in `groundZones.ts` (19 zones) + `rectMath.ts` rectangle subtraction, so no paving panel is drawn across a carriageway. Enforced by `npm run audit`.
- `tools/audit.ts` as a permanent gate: planting, roads, building overlaps, ground zones.
- Hedges: procedural leaf material + displaced geometry (was a flat green box — your "random grass lines").
- Girls' hostel: separate walled compound, own G4 gate, no through-road.
- Trees: denser canopies, deeper greens, lime-washed bark base instead of candy stripes.
- HUD: Part 2 hotbar removed.
- **Repo is now genuinely self-contained**: `game-assets/` (46 MB, 197 files), `map-data/` (5 MB), `reference-images/` (5.3 MB) committed; Vite resolves repo-first. A clone runs standalone.
- 12 commits, all pushed to `hackerlemonaru/ymca-faridabad-3d-world`.

### A4. What is outstanding in Part 1, in priority order

1. **Gate 1 exact replica** — needs the reference photo studied properly, not approximated.
2. **Facade accuracy pass** — recesses, white bands, window rhythm, entrance canopies per building.
3. **Per-zone unique textures** — the actual ask, still unmet.
4. **Your sign-off on the hostel compound.**
5. **The rest of the UI bug list.**

---

## PART B — "GTA V runs in a browser now" — the honest version

GTA V is ~100 GB of authored assets streamed from disk. Nobody is running GTA V in a browser. What *is* true, and what matters here:

- **WebGPU ships in Chrome, Firefox, Edge and Safari**, and three.js r184+ has a production WebGPU backend. It is several times faster for draw-call-heavy scenes, and it gives compute shaders and hardware occlusion queries — both of which this project will need in Part 4.
- **Compressed assets change the budget completely.** Draco/Meshopt cut geometry 87–95%; KTX2/Basis cuts texture VRAM 4–8× (a 4096² RGBA texture is ~67 MB raw, ~8 MB as KTX2).
- **LOD + impostors** are what make open worlds possible: billboarded distant trees cost 10× fewer polygons, and tuned LOD chains report 1.5–3× frame-rate gains.
- **Gaussian splats** are now a legitimate browser-renderable asset, which is the single biggest realism lever available to us (see C7).

So "crazy quality" here means: **nothing looks procedural up close where you actually walk, everything distant is cheap.** That is an authoring problem, not a rendering-power problem — which is exactly what the free AI tier below is for.

---

## PART C — The free-tier stack (18 verified resources)

### C1. Reasoning / vision / text — "the brain"

| # | Resource | Free allowance | Use in this project |
|---|---|---|---|
| 1 | **Google AI Studio (Gemini API)** — no card | Free tier is Flash/Flash-Lite only since Pro was removed on 1 Apr 2026. Sources give **1,000–1,500 RPD** and **10–15 RPM** for Flash; Flash-Lite ~15–30 RPM | **Biggest unlock.** Gemini vision over your 33 walkthrough stills + the satellite map to *extract facade specs automatically*: window counts, storey heights, band positions, colours per building. Feeds a machine-readable `facadeSpec` per B-id instead of me eyeballing |
| 2 | **NVIDIA NIM** (`build.nvidia.com`) | ~40 RPM, ~10,000 RPD per model, no daily token cap, needs Developer Program membership | Long batch jobs: generate 23 building specs, 45 NPC dialogue lines, 300 m of city-context building descriptions in one run |
| 3 | **Groq** | 30 RPM, 1,000 RPD, 8,000 TPM per model | Fast iteration on code review / shader authoring |
| 4 | **OpenRouter `:free` models** | 20 RPM, 50 RPD (1,000 RPD once $10 lifetime credit) | Fallback routing when Gemini 429s. Prompts may be logged |
| 5 | **Mistral free plan** | ~$10/month in API credits (Medium 3.5, Small 4, Codestral) | Codestral for the TS/shader grind; the $10 is the largest *credit* free tier available |
| 6 | **Cloudflare Workers AI** | **10,000 neurons/day, every account**, ~81 open models | Edge-side helpers later: Whisper for NPC voice, FLUX for texture variants, embeddings for prop search. Hard-stops rather than billing you — safe |

> **Dead ends to not re-plan around:** GitHub Models was **fully retired 30 July 2026** (playground, catalog, inference API, BYOK all gone). Hugging Face free accounts now get **$0.10/month** of Inference Provider credit — effectively not a free inference tier any more. Do not design around either.

### C2. 3D asset generation — "the props"

| # | Resource | Free allowance | Use |
|---|---|---|---|
| 7 | **Hunyuan3D 2.1 (open weights, self-host)** | Free, forever. Needs ~10 GB VRAM for shape, ~21 GB for shape+PBR texture. Shape model 3.3B, PBR texture model 2B. Blender add-on included | **The workhorse.** Run it on free GPU (C4) against reference crops to produce benches, bins, railings, signage boards, AC units, lab equipment, canteen furniture — the hundreds of small props currently missing. License excludes EU/UK/South Korea; **India is fine** |
| 8 | **Tripo AI** | 200–300 credits/month ≈ 7–13 models (sources differ), CC BY 4.0, public models on free tier | Hero props only: the Gate 1 wicket gate leaf, the library's blue portal ramp details, auditorium entrance |
| 9 | **Meshy** | 100 credits/month, ~5 image-to-3D runs at 20 credits each — **and downloads are blocked on the free plan**, so the GLB never reaches your disk | Effectively a *preview-only* tool. Useful to evaluate shapes, useless as a pipeline |
| 10 | **Tencent Hunyuan hosted** | ~20 free generations/day | Cheap daily text-to-3D for odd props, no VRAM needed |

### C3. Capturing reality — "the ground truth"

| # | Resource | Free allowance | Use |
|---|---|---|---|
| 11 | **Luma AI** | **Unlimited free captures**, cloud processed, PLY/GLB/USDZ export, commercial-by-default | **The accuracy lever.** If you walk one slow loop of the Main Avenue → Gate 1 → library frontage on your phone, that becomes a Gaussian splat we can literally measure the campus against. No more guessing from satellite crops |
| 12 | **Polycam / Scaniverse** | Polycam free tier (10 captures, watermark); Scaniverse 20,000 credits/month | Polycam's export breadth (PLY/GLTF/OBJ/FBX/USDZ/point clouds) is the best free option when we want a **mesh**, not just a splat |
| 13 | **Spark + SuperSplat** (open source, MIT-ish) | Free | **Spark** is the current best three.js splat renderer (World Labs, actively developed, supports PLY/SPZ/SPLAT/KSPLAT/SOG). SuperSplat is a free in-browser editor for cleaning floaters. This is how a captured splat ships in the actual build |

### C4. GPU — where the heavy lifting runs

| # | Resource | Free allowance | Use |
|---|---|---|---|
| 14 | **Kaggle Notebooks** | **~30 GPU-hours/week**, T4 or P100 (16 GB), 9–12 h sessions, 20 GB persisted output, scheduled reruns, no card | Best free GPU in 2026, full stop. Hunyuan3D shape pass fits in 16 GB. Scheduled notebook = unattended prop-generation nights |
| 15 | **Google Colab free** | T4 when available, ~12 h sessions, unpublished limits | Backup only; quota is variable |
| 16 | **Lightning AI + Modal** | Lightning: 15 credits/month ≈ 22 T4-hours, persistent VS Code/Jupyter. Modal: **$30/month free credits**, serverless, scales to zero | Modal is the good one for bursty batch jobs (e.g. bake 23 lightmaps once) without leaving a GPU idling |

### C5. Hosting & storage — "where it lives"

| # | Resource | Free allowance | Use |
|---|---|---|---|
| 17 | **Cloudflare Pages + R2** | Static requests **unlimited**, R2 10 GB storage + free egress, **no non-commercial restriction** | The real answer for shipping this. 100 GB of PBR assets on R2 with zero egress cost, and no licence problem |
| 18 | **Vercel Hobby** (you have this connected) | 100 GB transfer, 1M invocations, 4 CPU-hours, 60 s functions, **non-commercial only by ToS** | Perfect *right now* for the preview → production build of a personal project. Watch the 100 GB if we ship 50 MB of textures |
| + | **Google Cloud Always Free** | Cloud Run 2M req/mo + 180k vCPU-s, Firestore 1 GiB + 50k reads/day, Cloud Storage 5 GB (US regions only), Secret Manager 6 secrets, 50 GiB logs. Plus **Vertex AI Express Mode: 90 days, no billing account, any @gmail** | Free backend for leaderboards/settings persistence later, plus a second Gemini route (Vertex) that the $300 trial *does* cover even though AI Studio does not |
| + | **Google Cloud Vision + TTS** | Vision **1,000 units/month**; TTS **4M chars/month Standard** (~74 hours of speech) | Vision OCR on the reference photos to read real signage — directly serves the "no invented content" rule. TTS gives Part 3/4 NPC voices with an Indian-English accent for free |

### C6. What this adds up to, per month, at zero cost

- **~1,500 Gemini Flash calls** — 23 buildings × ~5 spec-extraction prompts = 115 calls. One run of the whole campus, twice a month, with headroom.
- **120 GPU-hours** (Kaggle 30/week) — roughly 300–500 Hunyuan3D prop generations at 15 min each.
- **10–15 Tripo models** — reserved for the six or seven genuinely hero objects.
- **4 million TTS characters** — about 74 hours of NPC speech; Part 3 needs maybe 2.
- **Unlimited captures** from Luma for geometry reference.
- **Unlimited static hosting** on Cloudflare, 10 GB asset storage.

### C7. The single highest-leverage change

**Stop modelling from satellite crops. Capture the campus.**

A 10-minute phone walk of Main Avenue → Gate 1 → library → Shri Krishna Bhawan, uploaded free to Luma, returns a splat we can (a) render as-is for background realism, (b) measure storey heights and gate geometry from, and (c) diff against the current model to find every wrong dimension. That would fix the gate replica, the hostel footprint and the facade accuracy in one pass — the three things that have caused three rejected passes.

Secondary lever: **Gemini vision over your 33 stills** to produce a `facadeSpec.json` per building. Right now facade details come from my reading of screenshots, which is exactly where "photo-accurate" keeps failing.

---

## PART D — Revised technical plan

### D1. Pipeline change (Part 1, next pass)

```
reference stills ──► Gemini vision ──► facadeSpec.json per B-id ──► BuildingKit parametric facade
reference crops ──► Hunyuan3D on Kaggle ──► GLB props ──► gltf-transform (meshopt) ──► repo
phone walkthrough ──► Luma splat ──► SuperSplat clean ──► Spark background layer (hero areas)
```

### D2. Rendering plan for Part 4 (so it is designed now, not retrofitted)

1. `WebGPURenderer` with WebGL2 fallback; hardware occlusion queries for interiors.
2. **KTX2/Basis** for every texture (`KTX2Loader` + `detectSupport()`), **Meshopt** for geometry.
3. Explicit `THREE.LOD` chains: trees (30k → 3k → billboard), buildings (full detail → block → box), crowd impostors.
4. Instanced everything already instanced today, plus instance-level culling.
5. Bake lightmaps for static interiors rather than realtime shadows.

### D3. The constraint I have to keep flagging

The workspace snapshot cap is **~128 MB** and we are at ~155 MB of home with `node_modules` excluded (repo is ~105 MB incl. `.git`). Every new prop, texture and splat competes with that ceiling. Options, in order of preference:

1. Keep authoring assets in the repo but push large binaries to **Cloudflare R2** (free, unlimited egress) and commit only manifests + thumbnails.
2. Raise the HF dataset archive to the primary store for anything > a few MB.
3. Move `reference-screenshots/` (5.8 MB) and `docs/` out of the snapshot.

---

## PART E — Decisions I need from you

1. **Capture permission** — will you walk and record the campus (phone camera, ~10 min)? That is the difference between guessing and measuring. Nothing else in this document improves accuracy as much.
2. **AI-generated props** — acceptable? Hunyuan3D self-hosted and Meshy free are CC BY 4.0 (attribution). I would keep AI generation for *props only* and keep every building hand-authored, since generated architecture will not match a specific 1969 red-brick facade.
3. **Accounts** — do you want to create free accounts for Kaggle (GPU), NVIDIA NIM, Tripo, Luma? I can drive all of them, but I cannot sign up on your behalf. If yes, drop the keys into `.secrets.env` and I will wire them the same way as GitHub/HF.
4. **Hosting target** — Cloudflare Pages (no commercial restriction, unlimited static) or stay on Vercel Hobby (simpler, but non-commercial only)? My recommendation: Cloudflare for the asset CDN, Vercel for the app shell.

---

## Sources

Gemini free tier quotas: [1](https://pecollective.com/tools/gemini-free-tier-guide/) [2](https://tokenmix.ai/blog/gemini-api-free-tier-limits) [3](https://www.cloudzero.com/blog/gemini-pricing/) ·
GCP Always Free + Vertex Express Mode: [4](https://klymentiev.com/blog/free-google-cloud-credits) [5](https://unicoconnect.com/blogs/google-cloud-free-tier-credits-india) ·
Cloudflare Workers AI neurons: [6](https://freeapihub.com/apis/cloudflare-workers-ai-api) [7](https://llmperks.com/cloudflare) ·
LLM tiers incl. dead GitHub Models / HF credit: [8](https://flatkey.ai/blog/free-llm-apis-2026) [9](https://dev.to/tariqnasser/free-llm-api-tiers-in-october-2026-whats-left-and-how-i-chain-them-227l) ·
3D generation free tiers: [10](https://www.pixmax.ai/blog/best-free-ai-image-to-3d-model-generator.html) [11](https://sorceress.games/blog/best-free-ai-3d-model-generator-game-prop-bench-2026) [12](https://tencent-hunyuan.github.io/) ·
Free GPU: [13](https://www.spheron.network/blog/google-colab-alternatives-8-gpu-clouds-compared-2026/) [14](https://gpu-hosting.org/free-gpu-vps/) ·
Gaussian splatting capture + viewers: [15](https://www.captures.studio/blogs/best-tools-for-creating-3d-gaussian-splats) [16](https://www.utsubo.com/blog/gaussian-splatting-guide) ·
WebGPU / three.js performance: [17](https://www.utsubo.com/blog/threejs-best-practices-100-tips) [18](https://www.abratabia.com/threejs/) ·
Vercel Hobby limits: [19](https://www.fencode.dev/en/blog/vercel-free-vs-pro-2026-official-limits-pricing) [20](https://formsubmit.app/blog/vercel-free-plan-limits) ·
Google Cloud TTS free chars: [21](https://diyai.io/ai-tools/audio-generation/google-cloud-text-to-speech-pricing/)
